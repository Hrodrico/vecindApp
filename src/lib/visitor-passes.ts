import { addDays } from "@/lib/datetime";
import { documentSchema, MAX_NAME, personNameSchema, plateSchema, REQUIRED_MESSAGE } from "@/lib/form-schemas";
import { normalizeSearch } from "@/lib/search";
import { phoneSchema, type VisitorPhoneMode } from "@/lib/visitors";
import type { VisitorPass, VisitorPassInput } from "@/types/content";

/**
 * Reglas del acceso previo: un titular autoriza a una visita y le envía un QR de un solo uso para un día. El QR no
 * da el paso: completa el formulario de la caseta, que confirma el RUT y llama a la casa, salvo que la vivienda haya
 * pedido que no la llamen.
 * * La base vuelve a exigir quién autoriza, el día, el máximo y el uso único (create_visitor_pass(), use_visitor_pass()).
 */

/** Se autoriza para hoy y hasta esta cantidad de días más. Debe coincidir con create_visitor_pass(). */
export const MAX_PASS_DAYS = 7;

/** Autorizaciones por usar de una vivienda (alcanza para un cumpleaños). Debe coincidir con create_visitor_pass(). */
export const MAX_ACTIVE_PASSES = 30;

const CODE_PREFIX = "acceso-previo:";
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Lo que lleva el QR: un número al azar, sin datos de nadie. Solo le sirve a la caseta, con su sesión. */
export const passCode = (id: string) => `${CODE_PREFIX}${id}`;

/** El id desde el texto de un QR, o null si es de otra cosa (ej: una cédula). */
export function passIdFromCode(text: string): string | null {
  const code = text.trim();
  if (!code.startsWith(CODE_PREFIX)) return null;
  const id = code.slice(CODE_PREFIX.length).toLowerCase();
  return UUID.test(id) ? id : null;
}

export type PassStatus = "upcoming" | "today" | "used" | "cancelled" | "expired";

/** `today`: "AAAA-MM-DD" en la zona del condominio. */
export function passStatus(pass: Pick<VisitorPass, "visitOn" | "usedAt" | "cancelledAt">, today: string): PassStatus {
  if (pass.cancelledAt) return "cancelled";
  if (pass.usedAt) return "used";
  if (pass.visitOn === today) return "today";
  return pass.visitOn < today ? "expired" : "upcoming";
}

/** Por qué un QR no sirve, para la caseta; null si sirve. `day` y `usedAt` ya escritos ("sáb 19 dic", "Hoy, 15:20"). */
export function passProblem(status: PassStatus, labels: { day: string; usedAt?: string }): string | null {
  const call = "Regístrala como cualquier visita y llama a la casa.";
  switch (status) {
    case "today":
      return null;
    case "used":
      return `Este QR ya se usó (${labels.usedAt ?? labels.day}) y sirve una sola vez. ${call}`;
    case "cancelled":
      return `La vivienda anuló esta autorización. ${call}`;
    case "upcoming":
      return `Este QR es para otro día: ${labels.day}. ${call}`;
    case "expired":
      return `Este QR venció: era para el ${labels.day}. ${call}`;
  }
}

export const passName = (pass: Pick<VisitorPass, "firstName" | "lastName">) => `${pass.firstName} ${pass.lastName}`;

type Identity = { rut?: string; foreignId?: string };

const samePerson = (pass: Identity, visitor: Identity) =>
  (pass.rut !== undefined && pass.rut === visitor.rut) ||
  (pass.foreignId !== undefined && pass.foreignId === visitor.foreignId);

/** La autorización de esa persona: la de esa vivienda o, si va a otra, la que haya (para avisarlo). */
export function findVisitorPass<T extends Identity & { unitId: string }>(
  passes: T[],
  visitor: Identity & { unitId?: string },
): T | undefined {
  const own = passes.filter((pass) => samePerson(pass, visitor));
  return own.find((pass) => pass.unitId === visitor.unitId) ?? own[0];
}

/**
 * Si lo que está en el formulario calza con lo autorizado. Con otra persona, otra casa u otro vehículo, la caseta
 * llama siempre, aunque la vivienda haya pedido que no.
 * * Sin el documento o la patente aún escritos, no hay nada que objetar: se revisa al completarlos.
 */
export function passMismatch(
  pass: Identity & { unitId: string; plate?: string },
  visitor: Identity & { unitId: string; plate?: string },
): "person" | "unit" | "plate" | null {
  if ((visitor.rut || visitor.foreignId) && !samePerson(pass, visitor)) return "person";
  if (visitor.unitId && visitor.unitId !== pass.unitId) return "unit";
  if (visitor.plate && visitor.plate !== pass.plate) return "plate";
  return null;
}

/** Texto buscable de una esperada (para `matchesSearch`). */
export function passSearchText(pass: VisitorPass, unitLabel: string): string {
  return normalizeSearch(
    [passName(pass), unitLabel, pass.rut?.replace("-", "") ?? "", pass.foreignId ?? "", pass.plate ?? ""].join(" "),
  );
}

export type VisitorPassFields = {
  firstName: string;
  lastName: string;
  rut: string;
  /** "on" si es extranjera sin RUT chileno. */
  foreignDocument: string;
  plate: string;
  foreignPlate: string;
  phone: string;
  visitOn: string;
  /** "on" para que la caseta no llame a la casa. */
  skipCall: string;
};

export type VisitorPassField = keyof VisitorPassFields;
export type VisitorPassErrors = Partial<Record<VisitorPassField, string>>;

/** Valida y normaliza el formulario: el mismo en el navegador y en el servidor. */
export function parseVisitorPass(
  fields: VisitorPassFields,
  context: { unitId: string; today: string; phone?: VisitorPhoneMode },
): { ok: true; input: VisitorPassInput } | { ok: false; fieldErrors: VisitorPassErrors } {
  const fieldErrors: VisitorPassErrors = {};
  const firstName = personNameSchema("nombre", MAX_NAME).safeParse(fields.firstName);
  const lastName = personNameSchema("apellido", MAX_NAME).safeParse(fields.lastName);
  const document = documentSchema(fields.foreignDocument === "on", true).safeParse(fields.rut);
  if (!firstName.success) fieldErrors.firstName = firstName.error.issues[0]?.message;
  if (!lastName.success) fieldErrors.lastName = lastName.error.issues[0]?.message;
  if (!document.success) fieldErrors.rut = document.error.issues[0]?.message;

  let plate: string | undefined;
  if (fields.plate.trim()) {
    const parsed = plateSchema(fields.foreignPlate === "on").safeParse(fields.plate);
    if (parsed.success) plate = parsed.data;
    else fieldErrors.plate = parsed.error.issues[0]?.message;
  }

  // * Siempre opcional, aunque la caseta deba pedirlo: quien autoriza puede no saberlo. No se guarda si no se usa.
  const phone = phoneSchema.safeParse(context.phone === "hidden" ? "" : fields.phone);
  if (!phone.success) fieldErrors.phone = phone.error.issues[0]?.message;

  if (!fields.visitOn) fieldErrors.visitOn = REQUIRED_MESSAGE;
  else if (!passDays(context.today).includes(fields.visitOn))
    fieldErrors.visitOn = `Elige un día entre hoy y los próximos ${MAX_PASS_DAYS} días.`;

  if (!firstName.success || !lastName.success || !document.success || Object.keys(fieldErrors).length > 0)
    return { ok: false, fieldErrors };
  return {
    ok: true,
    input: {
      unitId: context.unitId,
      visitOn: fields.visitOn,
      firstName: firstName.data,
      lastName: lastName.data,
      ...document.data,
      plate,
      phone: phone.data,
      skipCall: fields.skipCall === "on",
    },
  };
}

/** Los días que se pueden elegir, desde hoy. */
export function passDays(today: string): string[] {
  return Array.from({ length: MAX_PASS_DAYS + 1 }, (_, days) => addDays(today, days));
}

/**
 * "sábado, 19 de diciembre": el QR y su mensaje llevan siempre la fecha completa, porque se leen otro día que el
 * que se enviaron ("mañana" ya no sería cierto).
 */
export function passFullDay(visitOn: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(`${visitOn}T00:00:00Z`),
  );
}

/** El mensaje que acompaña al QR. `day`: "sábado, 19 de diciembre" (`passFullDay`). */
export function passMessage(pass: { firstName: string; day: string; communityName: string; plate?: string }): string {
  return [
    `Hola, ${pass.firstName}. Este es tu QR para entrar a ${pass.communityName} el ${pass.day}.`,
    `Muéstralo en la caseta y ten tu RUT a mano${pass.plate ? "; ven en el mismo vehículo que me dijiste" : ""}.`,
    "Sirve una sola vez.",
  ].join(" ");
}
