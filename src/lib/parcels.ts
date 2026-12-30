import { z } from "zod";
import { addDays } from "@/lib/datetime";
import { documentSchema, MAX_NAME, personNameSchema, REQUIRED_MESSAGE, requiredText } from "@/lib/form-schemas";
import { isUnitHolder } from "@/lib/residents";
import { normalizeSearch } from "@/lib/search";
import { shortName } from "@/lib/wall";
import type {
  Membership,
  ExpectedParcel,
  ExpectedParcelInput,
  Parcel,
  ParcelAuthorization,
  ParcelCloseReason,
  ParcelInput,
  ParcelInstruction,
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
/** Con una indicación (importante o no recibirla) dura más: una carta certificada puede tardar semanas. */
const INSTRUCTION_DAYS = 30;
export const MAX_EXPECTED_NOTE = 100;
/** Hasta cuándo se puede anunciar. */
const MAX_EXPECTED_AHEAD_DAYS = 60;

/**
 * Avisos de las que nadie retira: cada cuántos días se le recuerda al destinatario, desde el día siguiente a su llegada
 * (remind_parcels() en la base), y a los cuántos se avisa a la administración (alert_unclaimed_parcels()).
 */
export type ParcelSettings = { reminderDays: number; adminAlertDays: number };
export const DEFAULT_PARCEL_SETTINGS: ParcelSettings = { reminderDays: 1, adminAlertDays: 5 };
export const MAX_REMINDER_DAYS = 7;
export const MAX_ADMIN_ALERT_DAYS = 30;
/** Días sin retirar para marcarla atrasada; una refrigerada o importante, uno. */
const LATE_DAYS = 3;
/** Días que el vecino sigue viendo las que ya retiró. */
export const RECENT_PARCEL_DAYS = 30;

export const parcelStatusLabels: Record<ParcelStatus, string> = {
  pending: "Por entregar",
  delivered: "Entregada",
  closed: "Cerrada sin entregar",
};

export const closeReasonLabels: Record<ParcelCloseReason, string> = {
  moved: "Ya no vive aquí",
  unclaimed: "Nadie la reclamó",
  other: "Otro motivo",
  refused: "No se recibió, a pedido del vecino",
  returned: "Se devolvió al repartidor",
  administration: "La gestiona la administración",
};

/**
 * Motivos que se ofrecen al cerrar sin entregar, un caso de borde; `note` es la observación que se propone y se puede
 * cambiar. * Sin devoluciones: quien compró por error la retira y la devuelve por su cuenta.
 */
export const closeOptions = {
  moved: { note: "El destinatario ya no vive en esta casa." },
  unclaimed: { note: "Nadie la retiró después de los avisos." },
  other: { note: "" },
} satisfies Partial<Record<ParcelCloseReason, { note: string }>>;
export type ParcelCloseOption = keyof typeof closeOptions;
export const closeOptionKeys = Object.keys(closeOptions) as ParcelCloseOption[];

/** Lo que el vecino le pide a la caseta al anunciar una. */
export const instructionLabels: Record<ParcelInstruction, { label: string; hint: string }> = {
  receive: { label: "Recibirla", hint: "La registra y te avisamos." },
  important: { label: "Es importante", hint: "La recibe destacada y te la recordamos todos los días." },
  reject: { label: "No recibirla", hint: "No la recibe y te avisamos. Por ejemplo, una compra que anulaste." },
};
export const instructionKeys = Object.keys(instructionLabels) as ParcelInstruction[];

/** "Falabella" o el nombre escrito; un id que ya no está en la config se muestra tal cual. */
export function courierLabel(couriers: ParcelCourier[], courier: string, other?: string | null): string {
  if (courier === OTHER_COURIER) return other || "Otra empresa";
  return couriers.find((option) => option.id === courier)?.label ?? courier;
}

/** "1 paquete de Falabella", "2 cartas certificadas de Chilexpress". */
export function packagesLabel(packages: number, courier: string, letter = false): string {
  const [one, many] = letter ? ["carta certificada", "cartas certificadas"] : ["paquete", "paquetes"];
  return `${packages} ${packages === 1 ? one : many} de ${courier}`;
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

/** Una que llegó antes que su hogar es de quienes vivían ahí (igual que las políticas de la base). */
function isHouseholdParcel(
  parcel: Pick<Parcel, "unitId" | "receivedAt" | "movedAt">,
  { unitId, livingSince }: Membership,
): boolean {
  if (unitId !== parcel.unitId) return false;
  return !livingSince || new Date(parcel.movedAt ?? parcel.receivedAt) >= new Date(livingSince);
}

/** Personas a las que se avisa (mismas de parcel_recipients() en la base). */
export function parcelRecipients(
  parcel: Pick<Parcel, "unitId" | "recipientId" | "forHolders" | "receivedAt" | "movedAt">,
  people: Person[],
): Person[] {
  return people.filter(
    (person) =>
      person.active &&
      (parcel.forHolders
        ? person.memberships.some((m) => isHouseholdParcel(parcel, m) && isUnitHolder(m.relation))
        : person.id === parcel.recipientId),
  );
}

/** Quiénes la pueden retirar: cualquiera de la casa y el destinatario (aunque se haya mudado), que va primero. */
export function parcelPickups(
  parcel: Pick<Parcel, "unitId" | "recipientId" | "receivedAt" | "movedAt">,
  people: Person[],
): Person[] {
  return people
    .filter(
      (person) =>
        person.active &&
        (person.id === parcel.recipientId || person.memberships.some((m) => isHouseholdParcel(parcel, m))),
    )
    .toSorted((a, b) => Number(b.id === parcel.recipientId) - Number(a.id === parcel.recipientId));
}

/** Por entregar, de alguien que ya no vive ahí, y en la casa hay otro hogar: nadie de los de ahora la puede retirar. */
export function isPreviousHouseholdParcel(
  parcel: Pick<Parcel, "unitId" | "recipientId" | "receivedAt" | "movedAt" | "status" | "authorized">,
  people: Person[],
): boolean {
  return (
    parcel.status === "pending" &&
    !parcel.authorized &&
    parcelPickups(parcel, people).length === 0 &&
    people.some((person) => person.active && person.memberships.some((m) => m.unitId === parcel.unitId))
  );
}

const DAY = 24 * 60 * 60_000;

type LateFields = Pick<Parcel, "status" | "receivedAt" | "refrigerated" | "important">;

/** Desde cuándo una encomienda está atrasada: a los 3 días o, si es refrigerada o importante, al día siguiente. */
function parcelLateAt(parcel: LateFields): number {
  const days = parcel.refrigerated || parcel.important ? 1 : LATE_DAYS;
  return new Date(parcel.receivedAt).getTime() + days * DAY;
}

export function isParcelLate(parcel: LateFields, now: Date): boolean {
  return parcel.status === "pending" && now.getTime() > parcelLateAt(parcel);
}

/** Cuándo una de las que esperan pasa a "Atrasada" (para que la caseta la vea sin recargar: `RefreshAt`). */
export function parcelChanges(parcels: LateFields[], now: Date): string[] {
  return parcels
    .filter((parcel) => parcel.status === "pending" && parcelLateAt(parcel) > now.getTime())
    .map((parcel) => new Date(parcelLateAt(parcel)).toISOString());
}

/** Para la caseta: primero las que hay que revisar, luego las atrasadas, las importantes y, en cada grupo, la más antigua. */
export function sortPendingParcels(parcels: Parcel[], now: Date): Parcel[] {
  const rank = (parcel: Parcel) => (parcel.notMineAt ? 0 : isParcelLate(parcel, now) ? 1 : parcel.important ? 2 : 3);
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
    .filter(
      (item) =>
        item.expectedOn >= addDays(today, -(item.instruction === "receive" ? EXPECTED_PARCEL_DAYS : INSTRUCTION_DAYS)),
    )
    .toSorted((a, b) => a.expectedOn.localeCompare(b.expectedOn));
}

/** Lo que toda la caseta debe saber antes de recibir: primero las que no se reciben, luego las importantes. */
export function parcelInstructions(expected: ExpectedParcel[], today: string): ExpectedParcel[] {
  return currentExpected(expected, today)
    .filter((item) => item.instruction !== "receive")
    .toSorted((a, b) => Number(b.instruction === "reject") - Number(a.instruction === "reject"));
}

type ExpectedMatch = Pick<ExpectedParcel, "unitId" | "courier" | "courierOther" | "letter" | "instruction">;
type Arrived = Pick<ParcelInput, "unitId" | "courier" | "courierOther" | "letter">;

const sameCourier = (a: Pick<Arrived, "courier" | "courierOther">, b: Pick<Arrived, "courier" | "courierOther">) =>
  a.courier === b.courier && normalizeSearch(a.courierOther ?? "") === normalizeSearch(b.courierOther ?? "");

/**
 * El anuncio que cumple una encomienda, entre los de su destinatario. Una carta certificada calza con cualquier empresa:
 * quien la espera no siempre sabe cuál la trae. Primero la importante, para no perder la marca.
 * ! Nunca una que el vecino pidió no recibir: esa indicación sigue vigente.
 */
export function matchExpected<T extends ExpectedMatch>(arrived: Arrived, expected: T[]): T | undefined {
  return expected
    .filter(
      (item) =>
        item.instruction !== "reject" &&
        item.unitId === arrived.unitId &&
        item.letter === arrived.letter &&
        (arrived.letter || sameCourier(item, arrived)),
    )
    .toSorted((a, b) => Number(b.instruction === "important") - Number(a.instruction === "important"))[0];
}

/** El pedido de no recibirla que calza con la que se está registrando, para advertirlo. */
export function matchRejected<T extends ExpectedMatch>(arrived: Arrived, expected: T[]): T | undefined {
  if (arrived.letter) return undefined;
  return expected.find(
    (item) => item.instruction === "reject" && item.unitId === arrived.unitId && sameCourier(item, arrived),
  );
}

/** Aviso ya escrito para enviar por WhatsApp: la app no lo envía, lo decide el conserje. */
export function parcelMessage(data: {
  personName: string;
  /** Solo si el nombre no es de la casa. */
  recipientName?: string;
  packages: string;
  refrigerated: boolean;
  letter: boolean;
  late: boolean;
}): string {
  // * "Correspondencia": el detalle que sigue ya dice "1 carta certificada de…".
  const what = data.letter ? "correspondencia" : "una encomienda";
  const named = data.recipientName && `${what} a nombre de ${data.recipientName}`;
  const request = data.letter
    ? "Puede tener plazos, así que retírala lo antes posible, por favor."
    : data.refrigerated
      ? "Es refrigerada, así que retírala lo antes posible, por favor."
      : data.late
        ? "Favor, retirar apenas puedas."
        : "Cuando puedas, pasa a retirarla, por favor.";
  return [
    `Hola ${data.personName.split(" ")[0]}, ${data.late ? "¿qué tal?" : "¿cómo estás?"}`,
    data.late
      ? `Te recordamos que ${named ? `hay ${named}` : `tienes ${what}`} en la conserjería: ${data.packages}.`
      : `Llegó ${named ?? `${what} para ti`} a la conserjería: ${data.packages}.`,
    request,
    "¡Gracias!",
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
  letter: string;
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
  const letter = fields.letter === "on";
  return {
    ok: true,
    input: {
      ...recipient.input,
      packages,
      courier: courier.courier,
      courierOther: courier.courierOther,
      description: description || undefined,
      fragile: !letter && fields.fragile === "on",
      refrigerated: !letter && fields.refrigerated === "on",
      letter,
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

export type ExpectedParcelFields = {
  courier: string;
  courierOther: string;
  expectedOn: string;
  /** "on" si es una carta certificada. */
  letter: string;
  instruction: string;
  note: string;
};

/** Anuncio de una encomienda: la empresa, el día y qué debe hacer la caseta. `today`: "AAAA-MM-DD" en la zona del condominio. */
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
  const letter = fields.letter === "on";
  // ! Una carta certificada siempre se recibe: rechazarla no detiene sus plazos.
  const instruction = letter ? "important" : instructionKeys.find((key) => key === fields.instruction);
  if (!instruction) errors.instruction = "Elige qué debe hacer la conserjería.";
  const note = fields.note.trim();
  if (note.length > MAX_EXPECTED_NOTE) errors.note = `Como máximo ${MAX_EXPECTED_NOTE} caracteres.`;
  if (!courier.courier || !instruction || Object.keys(errors).length) return failed(errors);
  return {
    ok: true,
    input: {
      courier: courier.courier,
      courierOther: courier.courierOther,
      expectedOn: fields.expectedOn,
      letter,
      instruction,
      note: note || undefined,
    },
  };
}

/** Motivo y observación para cerrar sin entregar. */
export function parseClose(
  reason: string,
  note: string,
): { ok: true; reason: ParcelCloseOption; note?: string } | { ok: false; message: string } {
  const option = closeOptionKeys.find((key) => key === reason);
  if (!option) return { ok: false, message: "Elige el motivo." };
  const parsed = parseParcelNote(note);
  if (!parsed.ok) return parsed;
  if (option === "other" && !parsed.note) return { ok: false, message: "Escribe el motivo en la observación." };
  return { ok: true, reason: option, note: parsed.note };
}

/** Los días de cada aviso (administración). */
export function parseParcelSettings(
  reminderDays: string,
  adminAlertDays: string,
): { ok: true; settings: ParcelSettings } | { ok: false; message: string } {
  const days = (value: string, max: number) => {
    const number = value.trim() ? Number(value) : NaN;
    return Number.isInteger(number) && number >= 1 && number <= max ? number : null;
  };
  const reminder = days(reminderDays, MAX_REMINDER_DAYS);
  if (!reminder) return { ok: false, message: `El recordatorio va entre 1 y ${MAX_REMINDER_DAYS} días.` };
  const alert = days(adminAlertDays, MAX_ADMIN_ALERT_DAYS);
  if (!alert) return { ok: false, message: `El aviso a la administración va entre 1 y ${MAX_ADMIN_ALERT_DAYS} días.` };
  return { ok: true, settings: { reminderDays: reminder, adminAlertDays: alert } };
}

export function parseParcelNote(value: string): { ok: true; note?: string } | { ok: false; message: string } {
  const note = value.trim();
  if (note.length > MAX_PARCEL_NOTE) return { ok: false, message: `Como máximo ${MAX_PARCEL_NOTE} caracteres.` };
  return { ok: true, note: note || undefined };
}
