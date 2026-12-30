"use server";

import { after } from "next/server";
import { refresh, revalidatePath } from "next/cache";
import { site } from "@/lib/site";
import {
  addExpectedParcel,
  authorizeParcel,
  closeParcel,
  correctParcel,
  deleteExpectedParcel,
  deliverParcel,
  getBoothTerm,
  getEnabledFeatures,
  getExpectedParcels,
  getParcel,
  getLivingPeople,
  getUnits,
  noteParcelDelivery,
  registerParcel,
  rejectParcel,
  refuseExpectedParcel,
  setParcelPhoto,
  setParcelSettings,
} from "@/lib/data";
import { localDate } from "@/lib/datetime";
import { sendEmail } from "@/lib/email";
import { parcelEmail, type ParcelEmailNotice } from "@/lib/notifications";
import {
  AUTHORIZED_PICKUP,
  closeReasonLabels,
  matchExpected,
  parcelRecipients,
  parseAuthorization,
  parseClose,
  parseExpectedParcel,
  parseParcel,
  parseParcelNote,
  parseParcelSettings,
  parseRecipient,
  type AuthorizationFields,
  type ExpectedParcelFields,
  type ParcelFormFields,
} from "@/lib/parcels";
import { readPhotoUpload } from "@/lib/photos";
import { can } from "@/lib/roles";
import { getNow, getSession, getVisibleModules, type Session } from "@/lib/session";
import { shortName } from "@/lib/wall";
import type { Parcel, Person } from "@/types/content";
import type { ActionResult } from "@/components/ui/action-result";
import type { RegisterResult } from "@/components/parcels/types";
import { PARCELS_HREF, parcelContacts, parcelPackages, parcelPeople, parcelPhotoHref, parcelViewer } from "./view";

/**
 * * Encomiendas: la conserjería y la administración las registran y entregan; el destinatario autoriza a otra persona
 * * o dice que no es suya. Cada acción vuelve a validar sesión, módulo y permiso (con Supabase, la base otra vez). La
 * * notificación en la app la crea la base; el correo sale de aquí, uno por persona.
 */

const error = (message: string) => ({ status: "error", message }) as const;
const off = error("Encomiendas está desactivado por la administración.");
const forbidden = error("Solo la conserjería o la administración gestionan las encomiendas.");
const missing = error("La encomienda ya no existe.");

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "");

async function parcelSession(): Promise<Session | null> {
  const [session, modules] = await Promise.all([getSession(), getVisibleModules()]);
  return modules.parcels ? session : null;
}

/** La sesión si es del personal que gestiona encomiendas; si no, el error para responder. */
async function staffSession(): Promise<
  { session: Session; denied?: undefined } | { session?: undefined; denied: typeof off | typeof forbidden }
> {
  const session = await parcelSession();
  if (!session) return { denied: off };
  return can(session.resident, "parcels:manage") ? { session } : { denied: forbidden };
}

function changed() {
  revalidatePath(PARCELS_HREF, "layout");
  revalidatePath("/");
  refresh();
}

/** Correo a cada destinatario, en segundo plano, si "Avisos por correo" está encendido. */
async function email(
  parcel: Pick<Parcel, "packages" | "courier" | "courierOther" | "letter"> &
    Partial<Pick<Parcel, "forHolders" | "recipientName">>,
  recipients: Person[],
  notice: ParcelEmailNotice,
) {
  const to = recipients.filter((person) => person.email);
  if (!to.length || !(await getEnabledFeatures()).emailNotices) return;
  const term = await getBoothTerm();
  after(async () => {
    await Promise.all(
      to.map((person) =>
        sendEmail(
          person.email!,
          parcelEmail({
            ...notice,
            communityName: site.name,
            residentName: person.name,
            recipientName: parcel.forHolders ? parcel.recipientName : undefined,
            packages: parcelPackages(parcel),
            letter: parcel.letter,
            url: new URL(PARCELS_HREF, site.url).toString(),
            term,
          }),
        ),
      ),
    );
  });
}

/** Registra la encomienda y avisa. La foto llega después, ya comprimida. */
export async function registerParcelAction(fields: ParcelFormFields): Promise<RegisterResult> {
  const { session, denied } = await staffSession();
  if (denied) return denied;
  const [units, people] = await Promise.all([getUnits(), getLivingPeople()]);
  const parsed = parseParcel(fields, {
    unitIds: units.map((unit) => unit.id),
    people: parcelPeople(people),
    couriers: site.parcels.couriers,
  });
  if (!parsed.ok) return { ...error("Revisa los campos marcados."), fieldErrors: parsed.fieldErrors };
  const { input } = parsed;
  // * El anuncio que cumple se borra al registrarla (y, si era importante, la encomienda queda marcada).
  const expected = input.recipientId
    ? matchExpected(input, await getExpectedParcels({ personId: input.recipientId }))
    : undefined;
  const result = await registerParcel(input, expected?.id);
  if (!result.ok) return error(result.message);
  const parcel = result.id ? await getParcel(result.id, parcelViewer(session)) : null;
  if (!parcel) return error("No se pudo registrar la encomienda.");
  await email(parcel, parcelRecipients(parcel, people), { kind: "arrived", refrigerated: parcel.refrigerated });
  changed();
  const label = units.find((unit) => unit.id === parcel.unitId)?.label ?? "";
  return {
    status: "success",
    message: `Encomienda registrada: ${label}`,
    id: parcel.id,
    photoSrc: parcelPhotoHref(parcel.id),
    contacts: parcelContacts(parcel, people, false, await getBoothTerm()),
  };
}

export async function uploadParcelPhotoAction(formData: FormData): Promise<ActionResult> {
  const { denied } = await staffSession();
  if (denied) return denied;
  const upload = await readPhotoUpload(formData.get("photo"), formData.get("thumb"), site.parcels);
  if (!upload.ok) return error(upload.message);
  const result = await setParcelPhoto(field(formData, "parcelId"), { ...upload.photo, sortOrder: 0 });
  if (!result.ok) return error(result.message);
  changed();
  return { status: "success", message: "Foto guardada" };
}

export async function deliverParcelAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { session, denied } = await staffSession();
  if (denied) return denied;
  const parcel = await getParcel(field(formData, "id"), parcelViewer(session));
  if (!parcel) return missing;
  const pickup = field(formData, "pickup");
  if (!pickup) return error("Elige quién la retira.");
  const personId = pickup === AUTHORIZED_PICKUP ? null : pickup;
  const result = await deliverParcel(parcel.id, personId);
  if (!result.ok) return error(result.message);
  const people = await getLivingPeople();
  const name = shortName(
    (personId ? people.find((person) => person.id === personId)?.name : parcel.authorized?.name) ?? "",
  );
  await email(
    parcel,
    parcelRecipients(parcel, people).filter((person) => person.id !== personId),
    { kind: "picked-up", pickedUpBy: name },
  );
  changed();
  return { status: "success", message: `Entregada a ${name}` };
}

/** Cambia la casa o el destinatario: el correcto recibe su aviso (al anterior se lo corrige la base). */
export async function correctParcelAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { session, denied } = await staffSession();
  if (denied) return denied;
  const viewer = parcelViewer(session);
  const before = await getParcel(field(formData, "id"), viewer);
  if (!before) return missing;
  const [units, people] = await Promise.all([getUnits(), getLivingPeople()]);
  const parsed = parseRecipient(
    {
      unitId: field(formData, "unitId"),
      recipient: field(formData, "recipient"),
      recipientName: field(formData, "recipientName"),
    },
    { unitIds: units.map((unit) => unit.id), people: parcelPeople(people) },
  );
  if (!parsed.ok) return error(parsed.message);
  const result = await correctParcel(before.id, parsed.input);
  if (!result.ok) return error(result.message);
  const parcel = await getParcel(before.id, viewer);
  if (parcel) {
    const already = new Set(parcelRecipients(before, people).map((person) => person.id));
    await email(
      parcel,
      parcelRecipients(parcel, people).filter((person) => !already.has(person.id)),
      { kind: "arrived", refrigerated: parcel.refrigerated },
    );
  }
  changed();
  const label = units.find((unit) => unit.id === parsed.input.unitId)?.label ?? "";
  return { status: "success", message: `Destinatario guardado: ${label}` };
}

export async function closeParcelAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { session, denied } = await staffSession();
  if (denied) return denied;
  const parcel = await getParcel(field(formData, "id"), parcelViewer(session));
  if (!parcel) return missing;
  const parsed = parseClose(field(formData, "reason"), field(formData, "note"));
  if (!parsed.ok) return error(parsed.message);
  const result = await closeParcel(parcel.id, parsed.reason, parsed.note);
  if (!result.ok) return error(result.message);
  // * Quien dijo "No es mío" no recibe nada más de ella.
  if (!parcel.notMineAt)
    await email(parcel, parcelRecipients(parcel, await getLivingPeople()), {
      kind: "closed",
      reason: parsed.note ?? closeReasonLabels[parsed.reason],
    });
  changed();
  return { status: "success", message: "Encomienda cerrada sin entregar" };
}

export async function noteParcelAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { denied } = await staffSession();
  if (denied) return denied;
  const parsed = parseParcelNote(field(formData, "note"));
  if (!parsed.ok) return error(parsed.message);
  const result = await noteParcelDelivery(field(formData, "id"), parsed.note);
  if (!result.ok) return error(result.message);
  changed();
  return { status: "success", message: parsed.note ? "Nota guardada" : "Nota borrada" };
}

/**
 * La encomienda, si es de quien pide. A un vecino solo se le entregan las suyas; el personal ve todas, así que el
 * super administrador con vivienda se revisa en la base (y en el modo demo, aquí).
 */
async function ownParcel(formData: FormData) {
  const session = await parcelSession();
  if (!session) return { denied: off } as const;
  const viewer = parcelViewer(session);
  const parcel = await getParcel(field(formData, "id"), { ...viewer, manager: false });
  return parcel ? ({ parcel } as const) : ({ denied: missing } as const);
}

/** "No es mío": la caseta recibe el aviso y no la entrega hasta corregirla. */
export async function rejectParcelAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { parcel, denied } = await ownParcel(formData);
  if (denied) return denied;
  const result = await rejectParcel(parcel.id);
  if (!result.ok) return error(result.message);
  changed();
  return { status: "success", message: "Avisamos que no es tuya" };
}

export async function authorizeParcelAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult & { fieldErrors?: Partial<Record<keyof AuthorizationFields, string>> }> {
  const { parcel, denied } = await ownParcel(formData);
  if (denied) return denied;
  const parsed = parseAuthorization({
    firstName: field(formData, "firstName"),
    lastName: field(formData, "lastName"),
    rut: field(formData, "rut"),
    foreignDocument: field(formData, "foreignDocument"),
  });
  if (!parsed.ok) return { ...error("Revisa los campos marcados."), fieldErrors: parsed.fieldErrors };
  const result = await authorizeParcel(parcel.id, parsed.input);
  if (!result.ok) return error(result.message);
  changed();
  return { status: "success", message: `${parsed.input.name} puede retirarla` };
}

export async function unauthorizeParcelAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { parcel, denied } = await ownParcel(formData);
  if (denied) return denied;
  const result = await authorizeParcel(parcel.id, null);
  if (!result.ok) return error(result.message);
  changed();
  return { status: "success", message: "Autorización quitada" };
}

/** Anuncia una encomienda que espera en su vivienda activa: la ve solo la caseta. */
export async function expectParcelAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult & { fieldErrors?: Partial<Record<keyof ExpectedParcelFields, string>> }> {
  const session = await parcelSession();
  if (!session) return off;
  if (!session.unit) return error("Necesitas una vivienda para avisar.");
  const parsed = parseExpectedParcel(
    {
      courier: field(formData, "courier"),
      courierOther: field(formData, "courierOther"),
      expectedOn: field(formData, "expectedOn"),
      letter: field(formData, "letter"),
      instruction: field(formData, "instruction"),
      note: field(formData, "note"),
    },
    { couriers: site.parcels.couriers, today: localDate(await getNow(), site.timeZone) },
  );
  if (!parsed.ok) return { ...error("Revisa los campos marcados."), fieldErrors: parsed.fieldErrors };
  const result = await addExpectedParcel({ ...parsed.input, unitId: session.unit.id }, session.resident.id);
  if (!result.ok) return error(result.message);
  changed();
  return { status: "success", message: "Aviso guardado" };
}

export async function cancelExpectedParcelAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await parcelSession();
  if (!session) return off;
  const result = await deleteExpectedParcel(field(formData, "id"), session.resident.id);
  if (!result.ok) return error(result.message);
  changed();
  return { status: "success", message: "Aviso quitado" };
}

/** La caseta no recibió una que el vecino pidió rechazar: queda en el historial y se le avisa. */
export async function refuseParcelAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { denied } = await staffSession();
  if (denied) return denied;
  const expected = (await getExpectedParcels({})).find((item) => item.id === field(formData, "id"));
  if (!expected || expected.instruction !== "reject") return error("La indicación ya no existe.");
  const result = await refuseExpectedParcel(expected.id);
  if (!result.ok) return error(result.message);
  await email(
    { ...expected, packages: 1 },
    (await getLivingPeople()).filter((person) => person.id === expected.personId),
    { kind: "refused", note: expected.note },
  );
  changed();
  return { status: "success", message: "Anotado: no se recibió" };
}

/** Cada cuántos días se recuerda una sin retirar y cuándo se avisa a la administración. */
export async function setParcelSettingsAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await parcelSession();
  if (!session) return off;
  if (!can(session.resident, "parcels:settings")) return error("Solo la administración cambia estos avisos.");
  const parsed = parseParcelSettings(field(formData, "reminderDays"), field(formData, "adminAlertDays"));
  if (!parsed.ok) return error(parsed.message);
  const result = await setParcelSettings(parsed.settings);
  if (!result.ok) return error(result.message);
  changed();
  return { status: "success", message: "Avisos guardados" };
}
