import { z } from "zod";
import { addDays } from "@/lib/datetime";
import { documentSchema, MAX_NAME, personNameSchema, REQUIRED_MESSAGE, requiredText } from "@/lib/form-schemas";
import { isUnitHolder } from "@/lib/residents";
import { normalizeSearch } from "@/lib/search";
import { shortName } from "@/lib/wall";
import type {
  ExpectedParcel,
  ExpectedParcelInput,
  Parcel,
  ParcelAuthorization,
  ParcelCloseReason,
  ParcelInput,
  ParcelRecipient,
  ParcelStatus,
  Person,
} from "@/types/content";
import type { ParcelCourier } from "@/types/site";

/**
 * Reglas de las encomiendas (el libro de la caseta): validar el registro, quién ve cada una, cuáles están
 * atrasadas, quién la puede retirar y los textos que se repiten.
 * * La base vuelve a exigir todo esto (funciones register_parcel(), deliver_parcel() y otras).
 */

export const MAX_PACKAGES = 50;
export const MAX_PARCEL_DESCRIPTION = 200;
export const MAX_PARCEL_NOTE = 300;
const MAX_RECIPIENT_NAME = 80;
const MAX_COURIER_NAME = 40;

/** Empresa que no está en la lista del condominio: se escribe. */
export const OTHER_COURIER = "other";
/** En el formulario, el destinatario que no vive en la casa: se escribe su nombre. */
export const OTHER_RECIPIENT = "other";
/** En la entrega, la persona de fuera que autorizó el destinatario. */
export const AUTHORIZED_PICKUP = "authorized";

/** Días que se muestra un anuncio después de la fecha esperada. Debe coincidir con purge_old_parcels(). */
export const EXPECTED_PARCEL_DAYS = 7;
/** Hasta cuándo se puede anunciar. */
const MAX_EXPECTED_AHEAD_DAYS = 60;

export const DEFAULT_REMINDER_DAYS = 3;
export const MAX_REMINDER_DAYS = 15;
/** Días que el vecino sigue viendo las que ya retiró. */
export const RECENT_PARCEL_DAYS = 30;

export const parcelStatusLabels: Record<ParcelStatus, string> = {
  pending: "Por entregar",
  delivered: "Entregada",
  closed: "Cerrada sin entregar",
};

/** Motivos para cerrar sin entregar; `note` es la observación que se propone y se puede cambiar. */
export const closeReasons: Record<ParcelCloseReason, { label: string; note: string }> = {
  returned: { label: "Se devolvió al repartidor", note: "Se le entregó de vuelta al repartidor." },
  moved: { label: "Ya no vive aquí", note: "El destinatario ya no vive en esta casa." },
  unclaimed: { label: "Nadie la reclamó", note: "Nadie la retiró después de los avisos." },
  administration: {
    label: "La gestiona la administración",
    note: "La administración gestionará el paquete. Las consultas, con la administración.",
  },
};
export const closeReasonKeys = Object.keys(closeReasons) as ParcelCloseReason[];

/** "Falabella" o el nombre escrito; un id que ya no está en la config se muestra tal cual. */
export function courierLabel(couriers: ParcelCourier[], courier: string, other?: string | null): string {
  if (courier === OTHER_COURIER) return other || "Otra empresa";
  return couriers.find((option) => option.id === courier)?.label ?? courier;
}

/** "1 bulto de Falabella", "2 bultos de Starken". */
export function packagesLabel(packages: number, courier: string): string {
  return `${packages === 1 ? "1 bulto" : `${packages} bultos`} de ${courier}`;
}

/** Quién mira: `holderUnitIds`, las viviendas de las que es titular. */
export type ParcelViewer = { id: string; holderUnitIds: string[]; manager: boolean };

/** Es suya: es el destinatario o, si el nombre no es de la casa, un titular. */
export function isParcelOwner(
  parcel: Pick<Parcel, "unitId" | "recipientId" | "forHolders">,
  viewer: Pick<ParcelViewer, "id" | "holderUnitIds">,
): boolean {
  return parcel.forHolders ? viewer.holderUnitIds.includes(parcel.unitId) : parcel.recipientId === viewer.id;
}

/** ! Nunca el resto de la casa: un regalo dejaría de ser sorpresa. */
export function canViewParcel(parcel: Parcel, viewer: ParcelViewer): boolean {
  return viewer.manager || isParcelOwner(parcel, viewer);
}

/** Personas a las que se avisa (mismas de parcel_recipients() en la base). */
export function parcelRecipients(
  parcel: Pick<Parcel, "unitId" | "recipientId" | "forHolders">,
  people: Person[],
): Person[] {
  return people.filter(
    (person) =>
      person.active &&
      (parcel.forHolders
        ? person.memberships.some((m) => m.unitId === parcel.unitId && isUnitHolder(m.relation))
        : person.id === parcel.recipientId),
  );
}

/** Quiénes la pueden retirar: cualquiera de la casa y el destinatario (aunque se haya mudado), que va primero. */
export function parcelPickups(parcel: Pick<Parcel, "unitId" | "recipientId">, people: Person[]): Person[] {
  return people
    .filter(
      (person) =>
        person.active &&
        (person.id === parcel.recipientId || person.memberships.some((m) => m.unitId === parcel.unitId)),
    )
    .toSorted((a, b) => Number(b.id === parcel.recipientId) - Number(a.id === parcel.recipientId));
}

const DAY = 24 * 60 * 60_000;

/** Días sin retirar antes de recordarla: una refrigerada, al día siguiente. Debe coincidir con remind_parcels(). */
export function parcelReminderDays(parcel: Pick<Parcel, "refrigerated">, reminderDays: number): number {
  return parcel.refrigerated ? 1 : reminderDays;
}

export function isParcelLate(
  parcel: Pick<Parcel, "status" | "receivedAt" | "refrigerated">,
  now: Date,
  reminderDays: number,
): boolean {
  return (
    parcel.status === "pending" &&
    now.getTime() - new Date(parcel.receivedAt).getTime() > parcelReminderDays(parcel, reminderDays) * DAY
  );
}

/** Para la caseta: primero las que hay que revisar, luego las atrasadas y, en cada grupo, la más antigua. */
export function sortPendingParcels(parcels: Parcel[], now: Date, reminderDays: number): Parcel[] {
  const rank = (parcel: Parcel) => (parcel.notMineAt ? 0 : isParcelLate(parcel, now, reminderDays) ? 1 : 2);
  return parcels.toSorted((a, b) => rank(a) - rank(b) || a.receivedAt.localeCompare(b.receivedAt));
}

/** Texto buscable: destinatario, casa, quien la retiró, empresa y descripción. */
export function parcelSearchText(parcel: Parcel, unitLabel: string, courier: string): string {
  return normalizeSearch(
    [parcel.recipientName, unitLabel, courier, parcel.description, parcel.deliveredToName, parcel.authorized?.name]
      .filter(Boolean)
      .join(" "),
  );
}

/** Anuncios que aún se muestran: hasta unos días después de la fecha esperada. `today`: "AAAA-MM-DD". */
export function currentExpected(expected: ExpectedParcel[], today: string): ExpectedParcel[] {
  return expected
    .filter((item) => item.expectedOn >= addDays(today, -EXPECTED_PARCEL_DAYS))
    .toSorted((a, b) => a.expectedOn.localeCompare(b.expectedOn));
}

/** Aviso ya escrito para enviar por WhatsApp: la app no lo envía, lo decide el conserje. */
export function parcelMessage(data: {
  personName: string;
  /** Solo si el nombre no es de la casa. */
  recipientName?: string;
  packages: string;
  refrigerated: boolean;
  late: boolean;
}): string {
  const whose = data.recipientName ? `una encomienda a nombre de ${data.recipientName}` : "una encomienda para ti";
  return [
    `Hola ${data.personName.split(" ")[0]}, ${data.late ? "te recordamos que hay" : "llegó"} ${whose} en la conserjería: ${data.packages}.`,
    data.refrigerated ? "Es refrigerada: retírala pronto, por favor." : "Puedes pasar a retirarla.",
  ].join(" ");
}

/** Cómo se nombra a quien la retira: "Karla Soto". */
export const pickupName = (person: Pick<Person, "name">) => shortName(person.name);

// * Formularios: cada `parse…` valida y normaliza, en el navegador y otra vez en el servidor.

export type ParcelFormFields = {
  unitId: string;
  /** Id de la persona, `OTHER_RECIPIENT` o "". */
  recipient: string;
  recipientName: string;
  packages: string;
  courier: string;
  courierOther: string;
  description: string;
  /** "on" si está marcada. */
  fragile: string;
  refrigerated: string;
};
export type ParcelField = keyof ParcelFormFields;
export type ParcelFieldErrors = Partial<Record<ParcelField, string>>;

/** Persona que se puede elegir como destinatario en cada casa. */
export type ParcelPerson = { id: string; unitId: string; name: string };

type Parsed<T, K extends string> =
  { ok: true; input: T } | { ok: false; message: string; fieldErrors: Partial<Record<K, string>> };

const firstIssue = (error: z.ZodError) => error.issues[0]?.message;

function failed<K extends string>(fieldErrors: Partial<Record<K, string>>) {
  return {
    ok: false as const,
    message: (Object.values(fieldErrors)[0] as string | undefined) ?? "Revisa los datos.",
    fieldErrors,
  };
}

/** Casa y destinatario: al registrar y al corregir. */
export function parseRecipient(
  fields: Pick<ParcelFormFields, "unitId" | "recipient" | "recipientName">,
  context: { unitIds: string[]; people: ParcelPerson[] },
): Parsed<ParcelRecipient, "unitId" | "recipient" | "recipientName"> {
  const errors: ParcelFieldErrors = {};
  if (!context.unitIds.includes(fields.unitId)) errors.unitId = fields.unitId ? "Elige la vivienda." : REQUIRED_MESSAGE;
  if (fields.recipient === OTHER_RECIPIENT) {
    const name = requiredText("nombre", MAX_RECIPIENT_NAME).safeParse(fields.recipientName);
    if (name.success && !errors.unitId) return { ok: true, input: { unitId: fields.unitId, recipientName: name.data } };
    if (!name.success) errors.recipientName = firstIssue(name.error);
    return failed(errors);
  }
  if (!fields.recipient) errors.recipient = REQUIRED_MESSAGE;
  else if (!context.people.some((person) => person.id === fields.recipient && person.unitId === fields.unitId))
    errors.recipient = "Elige a alguien de esa casa u otra persona.";
  if (errors.unitId || errors.recipient) return failed(errors);
  return { ok: true, input: { unitId: fields.unitId, recipientId: fields.recipient } };
}

function parseCourier(
  fields: { courier: string; courierOther: string },
  couriers: ParcelCourier[],
): { courier?: string; courierOther?: string; errors: { courier?: string; courierOther?: string } } {
  if (fields.courier === OTHER_COURIER) {
    const other = requiredText("nombre", MAX_COURIER_NAME).safeParse(fields.courierOther);
    return other.success
      ? { courier: OTHER_COURIER, courierOther: other.data, errors: {} }
      : { errors: { courierOther: firstIssue(other.error) } };
  }
  if (couriers.some((courier) => courier.id === fields.courier)) return { courier: fields.courier, errors: {} };
  return { errors: { courier: fields.courier ? "Elige la empresa de la lista." : REQUIRED_MESSAGE } };
}

export function parseParcel(
  fields: ParcelFormFields,
  context: { unitIds: string[]; people: ParcelPerson[]; couriers: ParcelCourier[] },
): Parsed<ParcelInput, ParcelField> {
  const recipient = parseRecipient(fields, context);
  const errors: ParcelFieldErrors = recipient.ok ? {} : { ...recipient.fieldErrors };
  const packages = Number(fields.packages);
  if (!fields.packages.trim()) errors.packages = REQUIRED_MESSAGE;
  else if (!Number.isInteger(packages) || packages < 1 || packages > MAX_PACKAGES)
    errors.packages = `Escribe un número entre 1 y ${MAX_PACKAGES}.`;
  const courier = parseCourier(fields, context.couriers);
  Object.assign(errors, courier.errors);
  const description = fields.description.trim();
  if (description.length > MAX_PARCEL_DESCRIPTION)
    errors.description = `Como máximo ${MAX_PARCEL_DESCRIPTION} caracteres.`;
  if (!recipient.ok || !courier.courier || Object.keys(errors).length) return failed(errors);
  return {
    ok: true,
    input: {
      ...recipient.input,
      packages,
      courier: courier.courier,
      courierOther: courier.courierOther,
      description: description || undefined,
      fragile: fields.fragile === "on",
      refrigerated: fields.refrigerated === "on",
    },
  };
}

export type AuthorizationFields = { firstName: string; lastName: string; rut: string; foreignDocument: string };

/** Persona de fuera de la casa: nombre, apellido y RUT (o pasaporte), que la caseta le pide al retirar. */
export function parseAuthorization(
  fields: AuthorizationFields,
): Parsed<ParcelAuthorization, keyof AuthorizationFields> {
  const errors: Partial<Record<keyof AuthorizationFields, string>> = {};
  const firstName = personNameSchema("nombre", MAX_NAME).safeParse(fields.firstName);
  const lastName = personNameSchema("apellido", MAX_NAME).safeParse(fields.lastName);
  const document = documentSchema(fields.foreignDocument === "on", true).safeParse(fields.rut);
  if (!firstName.success) errors.firstName = firstIssue(firstName.error);
  if (!lastName.success) errors.lastName = firstIssue(lastName.error);
  if (!document.success) errors.rut = firstIssue(document.error);
  if (!firstName.success || !lastName.success || !document.success) return failed(errors);
  return { ok: true, input: { name: `${firstName.data} ${lastName.data}`, ...document.data } };
}

export type ExpectedParcelFields = { courier: string; courierOther: string; expectedOn: string };

/** Anuncio de una encomienda: la empresa y el día. `today`: "AAAA-MM-DD" en la zona del condominio. */
export function parseExpectedParcel(
  fields: ExpectedParcelFields,
  context: { couriers: ParcelCourier[]; today: string },
): Parsed<Omit<ExpectedParcelInput, "unitId">, keyof ExpectedParcelFields> {
  const courier = parseCourier(fields, context.couriers);
  const errors: Partial<Record<keyof ExpectedParcelFields, string>> = { ...courier.errors };
  if (!fields.expectedOn) errors.expectedOn = REQUIRED_MESSAGE;
  else if (
    !z.iso.date().safeParse(fields.expectedOn).success ||
    fields.expectedOn < context.today ||
    fields.expectedOn > addDays(context.today, MAX_EXPECTED_AHEAD_DAYS)
  )
    errors.expectedOn = `Elige un día desde hoy y hasta ${MAX_EXPECTED_AHEAD_DAYS} días más.`;
  if (!courier.courier || Object.keys(errors).length) return failed(errors);
  return {
    ok: true,
    input: { courier: courier.courier, courierOther: courier.courierOther, expectedOn: fields.expectedOn },
  };
}

/** Motivo y observación para cerrar sin entregar. */
export function parseClose(
  reason: string,
  note: string,
): { ok: true; reason: ParcelCloseReason; note?: string } | { ok: false; message: string } {
  if (!(closeReasonKeys as string[]).includes(reason)) return { ok: false, message: "Elige el motivo." };
  const parsed = parseParcelNote(note);
  return parsed.ok ? { ok: true, reason: reason as ParcelCloseReason, note: parsed.note } : parsed;
}

export function parseParcelNote(value: string): { ok: true; note?: string } | { ok: false; message: string } {
  const note = value.trim();
  if (note.length > MAX_PARCEL_NOTE) return { ok: false, message: `Como máximo ${MAX_PARCEL_NOTE} caracteres.` };
  return { ok: true, note: note || undefined };
}
