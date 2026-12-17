import { addDays } from "@/lib/datetime";
import { documentSchema, MAX_NAME, personNameSchema, plateSchema, REQUIRED_MESSAGE } from "@/lib/form-schemas";
import { normalizeSearch } from "@/lib/search";
import { companySchema, phoneSchema, type VisitorPhoneMode } from "@/lib/visitors";
import type { VisitorPass, VisitorPassInput } from "@/types/content";

/**
 * Reglas del acceso previo: un titular autoriza a una visita y le envía un QR de un solo uso para un día. El QR no
 * da el paso: completa el formulario de la caseta, que confirma el RUT y llama a la casa, salvo que la vivienda haya
 * pedido que no la llamen. Una empresa que hace un trabajo en la casa se autoriza igual para su primer día, sin QR y
 * llamando siempre; después la caseta la encuentra en el registro de visitas.
 * * La base vuelve a exigir quién autoriza, el día, el máximo y el uso único (create_visitor_pass(), use_visitor_pass()).
 */

/** Se autoriza para hoy y hasta esta cantidad de días más. Debe coincidir con create_visitor_pass(). */
export const MAX_PASS_DAYS = 7;

/** Patentes de una empresa. Debe coincidir con visitor_passes_contractor_plates_check. */
export const MAX_PASS_PLATES = 3;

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

/** `today`: "AAAA-MM-DD" en la zona del condominio. La de una empresa sirve todo su día: llega en varios vehículos. */
export function passStatus(
  pass: Pick<VisitorPass, "visitOn" | "usedAt" | "cancelledAt" | "company">,
  today: string,
): PassStatus {
  if (pass.cancelledAt) return "cancelled";
  if (pass.usedAt && !(pass.company && pass.visitOn === today)) return "used";
  if (pass.visitOn === today) return "today";
  return pass.visitOn < today ? "expired" : "upcoming";
}

/** Si es de hoy y aún no llega nadie: la lista de esperadas de la caseta. */
export const passAwaited = (pass: Parameters<typeof passStatus>[0], today: string) =>
  !pass.usedAt && passStatus(pass, today) === "today";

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

/** "Aires Sur (Luis Rojas)" si es una empresa; si no, el nombre. */
export const passTitle = (pass: Pick<VisitorPass, "firstName" | "lastName" | "company">) =>
  pass.company ? `${pass.company} (${passName(pass)})` : passName(pass);

/** Todas las patentes autorizadas. */
export const passPlates = (pass: Pick<VisitorPass, "plate" | "extraPlates">) =>
  pass.plate ? [pass.plate, ...(pass.extraPlates ?? [])] : [];

type Identity = { rut?: string; foreignId?: string };
type Plates = { company?: string; plate?: string; extraPlates?: string[] };

const samePerson = (pass: Identity, visitor: Identity) =>
  (pass.rut !== undefined && pass.rut === visitor.rut) ||
  (pass.foreignId !== undefined && pass.foreignId === visitor.foreignId);

/**
 * La autorización de esa persona: la de esa vivienda o, si va a otra, la que haya (para avisarlo). La de una empresa
 * vale también por cualquiera de sus patentes, aunque conduzca otra persona.
 */
export function findVisitorPass<T extends Identity & Plates & { unitId: string }>(
  passes: T[],
  visitor: Identity & { unitId?: string; plate?: string },
): T | undefined {
  const people = passes.filter((pass) => samePerson(pass, visitor));
  const own = people.length
    ? people
    : passes.filter((pass) => pass.company && visitor.plate && passPlates(pass).includes(visitor.plate));
  return own.find((pass) => pass.unitId === visitor.unitId) ?? own[0];
}

/**
 * Si lo que está en el formulario calza con lo autorizado. Con otra persona, otra casa u otro vehículo, la caseta
 * llama siempre, aunque la vivienda haya pedido que no.
 * * Sin el documento o la patente aún escritos, no hay nada que objetar: se revisa al completarlos. Tampoco si la
 * * vivienda no sabía en qué vehículo viene la empresa.
 */
export function passMismatch(
  pass: Identity & Plates & { unitId: string },
  visitor: Identity & { unitId: string; plate?: string },
): "person" | "unit" | "plate" | null {
  if ((visitor.rut || visitor.foreignId) && !samePerson(pass, visitor)) return "person";
  if (visitor.unitId && visitor.unitId !== pass.unitId) return "unit";
  const plates = passPlates(pass);
  if (visitor.plate && !plates.includes(visitor.plate) && !(pass.company && !plates.length)) return "plate";
  return null;
}

/** Texto buscable de una esperada (para `matchesSearch`). */
export function passSearchText(pass: VisitorPass, unitLabel: string): string {
  return normalizeSearch(
    [passTitle(pass), unitLabel, pass.rut?.replace("-", "") ?? "", pass.foreignId ?? "", ...passPlates(pass)].join(" "),
  );
}

export type VisitorPassFields = {
  /** "company" si es una empresa; si no, una visita. */
  kind: string;
  company: string;
  firstName: string;
  lastName: string;
  rut: string;
  /** "on" si es extranjera sin RUT chileno. */
  foreignDocument: string;
  plate: string;
  /** Otros vehículos de la empresa. */
  plate2: string;
  plate3: string;
  /** "on": vale para todas las patentes. */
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
  const isCompany = fields.kind === "company";
  const company = companySchema.safeParse(isCompany ? fields.company : "");
  if (!company.success) fieldErrors.company = company.error.issues[0]?.message;
  else if (isCompany && !company.data) fieldErrors.company = REQUIRED_MESSAGE;

  const firstName = personNameSchema("nombre", MAX_NAME).safeParse(fields.firstName);
  const lastName = personNameSchema("apellido", MAX_NAME).safeParse(fields.lastName);
  const document = documentSchema(fields.foreignDocument === "on", true).safeParse(fields.rut);
  if (!firstName.success) fieldErrors.firstName = firstName.error.issues[0]?.message;
  if (!lastName.success) fieldErrors.lastName = lastName.error.issues[0]?.message;
  if (!document.success) fieldErrors.rut = document.error.issues[0]?.message;

  const plates = new Set<string>();
  for (const name of isCompany ? (["plate", "plate2", "plate3"] as const) : (["plate"] as const)) {
    if (!fields[name].trim()) continue;
    const parsed = plateSchema(fields.foreignPlate === "on").safeParse(fields[name]);
    if (parsed.success) plates.add(parsed.data);
    else fieldErrors[name] = parsed.error.issues[0]?.message;
  }
  const [plate, ...extraPlates] = plates;

  // * Siempre opcional, aunque la caseta deba pedirlo: quien autoriza puede no saberlo. No se guarda si no se usa.
  const phone = phoneSchema.safeParse(context.phone === "hidden" ? "" : fields.phone);
  if (!phone.success) fieldErrors.phone = phone.error.issues[0]?.message;

  if (!fields.visitOn) fieldErrors.visitOn = REQUIRED_MESSAGE;
  else if (!passDays(context.today).includes(fields.visitOn))
    fieldErrors.visitOn = `Elige un día entre hoy y los próximos ${MAX_PASS_DAYS} días.`;

  if (
    !firstName.success ||
    !lastName.success ||
    !document.success ||
    !company.success ||
    Object.keys(fieldErrors).length > 0
  )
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
      ...(isCompany && { company: company.data, extraPlates }),
      // * A una empresa la recibe alguien de la casa: la caseta siempre llama.
      skipCall: !isCompany && fields.skipCall === "on",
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

/**
 * El mensaje que acompaña al QR. `day`: "sábado, 19 de diciembre" (`passFullDay`). `privacyUrl`: el aviso de
 * privacidad, porque la caseta registrará sus datos (Ley 21.719: informar al recogerlos).
 */
export function passMessage(pass: {
  firstName: string;
  day: string;
  communityName: string;
  plate?: string;
  privacyUrl: string;
}): string {
  return [
    `Hola, ${pass.firstName}. Este es tu QR para entrar a ${pass.communityName} el ${pass.day}.`,
    `Muéstralo en la caseta y ten tu RUT a mano${pass.plate ? "; ven en el mismo vehículo que me dijiste" : ""}.`,
    "Sirve una sola vez.",
    `Cómo se cuidan tus datos: ${pass.privacyUrl}`,
  ].join(" ");
}
