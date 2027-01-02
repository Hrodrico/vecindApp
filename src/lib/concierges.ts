import { MAX_NAME, personNameSchema, REQUIRED_MESSAGE, rutSchema } from "@/lib/form-schemas";
import { addDays, localDate, zonedToUtc } from "@/lib/datetime";
import { can, type Permission, committeeCan, type Actor } from "@/lib/roles";
import type { Concierge, ConciergeInput, ConciergeKind, ConciergeSettings, ConciergeStatus } from "@/types/content";

/**
 * * Conserje de turno: la cuenta de conserjería es compartida (el correo de la caseta), así que cada conserje
 * * se identifica al empezar su turno con su nombre y su PIN. El turno queda en una cookie del equipo de la
 * * caseta y la app lo envía a la base en cada petición (cabecera `x-concierge-shift`), que marca con él cada
 * * acción. La base valida que el turno sea de la misma cuenta y siga abierto.
 */

/** Cookie del equipo de la caseta con el turno abierto (httpOnly). */
export const CONCIERGE_SHIFT_COOKIE = "concierge_shift";
/** Cabecera con la que la app envía el turno a la base (la lee current_concierge_shift_id()). */
export const CONCIERGE_SHIFT_HEADER = "x-concierge-shift";
/** "Seguir sin identificarme": la caseta no vuelve a ir al turno al abrir la app hasta el próximo cambio de turno. */
export const CONCIERGE_SHIFT_SKIP_COOKIE = "concierge_shift_skip";
/** Último conserje que trabajó en este equipo: si su turno se cerró por la hora, sigue con solo su PIN. */
export const CONCIERGE_LAST_COOKIE = "concierge_last";
/** Minutos antes del cambio de turno en que el header avisa que el turno termina. */
export const SHIFT_WARNING_MINUTES = 5;

export const PIN_LENGTHS = [4, 6] as const;
export const DEFAULT_CONCIERGE_SETTINGS: ConciergeSettings = { pinLength: 4, shiftTimes: ["08:00", "20:00"] };

/** Días que mira el aviso de acciones sin identificar. */
export const UNIDENTIFIED_DAYS = 7;

export const conciergeStatusLabels: Record<ConciergeStatus, string> = {
  approved: "Aprobado",
  pending: "Pendiente",
  rejected: "Rechazado",
  inactive: "Dado de baja",
};

export const conciergeKindLabels: Record<ConciergeKind, string> = { regular: "Titular", replacement: "Reemplazo" };

export const isConciergeKind = (value: string): value is ConciergeKind => Object.hasOwn(conciergeKindLabels, value);

/** Un id de turno bien formado (la base además revisa que sea de la cuenta y siga abierto). */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isShiftId(value: string | undefined): value is string {
  return Boolean(value && UUID.test(value));
}

/**
 * Quién gestiona a los conserjes (cargar, aprobar reemplazos, restablecer el PIN): la administración y el
 * super administrador; el comité, solo con "El comité gestiona a los conserjes".
 * ! La base repite la regla en can_manage_concierges().
 */
export function canManageConcierges(actor: Actor) {
  return can(actor, "residents:manage") || committeeCan(actor, "conciergeCommitteeManage");
}

/** Largo del PIN y horarios de turno: solo la administración y el super administrador. */
export const CONCIERGE_SETTINGS_PERMISSION: Permission = "residents:manage";

/** "juan CARLOS" → "Juan Carlos" (igual que title_case_name() en la base). */
export function titleCaseName(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("es-CL")
    .replace(/(^|[\s'’-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toLocaleUpperCase("es-CL"));
}

export function conciergeName(concierge: Pick<Concierge, "firstName" | "lastName">): string {
  return `${concierge.firstName} ${concierge.lastName}`.trim();
}

export type ConciergeFormFields = { rut: string; firstName: string; lastName: string };
export type ConciergeField = keyof ConciergeFormFields | "pin";
export type ConciergeFieldErrors = Partial<Record<ConciergeField, string>>;

export type ParsedConcierge =
  { ok: true; input: ConciergeInput } | { ok: false; message: string; fieldErrors: ConciergeFieldErrors };

/** RUT, nombre y apellido de un conserje, con mayúscula inicial. */
export function parseConcierge(fields: ConciergeFormFields): ParsedConcierge {
  const fieldErrors: ConciergeFieldErrors = {};
  const rut = fields.rut.trim() ? rutSchema.safeParse(fields.rut) : null;
  const firstName = personNameSchema("nombre", MAX_NAME).safeParse(fields.firstName);
  const lastName = personNameSchema("apellido", MAX_NAME).safeParse(fields.lastName);
  if (!rut) fieldErrors.rut = REQUIRED_MESSAGE;
  else if (!rut.success) fieldErrors.rut = rut.error.issues[0]?.message;
  if (!firstName.success) fieldErrors.firstName = firstName.error.issues[0]?.message;
  if (!lastName.success) fieldErrors.lastName = lastName.error.issues[0]?.message;
  if (!rut?.success || !firstName.success || !lastName.success)
    return { ok: false, message: Object.values(fieldErrors)[0] ?? "Revisa los datos.", fieldErrors };
  return {
    ok: true,
    input: { rut: rut.data, firstName: titleCaseName(firstName.data), lastName: titleCaseName(lastName.data) },
  };
}

/** Solo dígitos, hasta el largo del PIN, mientras se escribe. */
export function pinInput(value: string, length: number): string {
  return value.replace(/\D/g, "").slice(0, length);
}

/** El PIN: solo dígitos y del largo de la comunidad. */
export function pinError(pin: string, length: number): string | null {
  if (!pin) return REQUIRED_MESSAGE;
  if (!/^\d+$/.test(pin)) return "El PIN solo lleva números.";
  if (pin.length !== length) return `El PIN tiene ${length} dígitos.`;
  return null;
}

export function isPinLength(value: number): value is ConciergeSettings["pinLength"] {
  return (PIN_LENGTHS as readonly number[]).includes(value);
}

/**
 * Turnos del condominio: cuántos hay al día y a qué hora empieza el primero. Todos duran lo mismo, así que el
 * resto de las horas se calcula (no se pueden escribir disparejas, ej: 08:00 y 09:00 para dos turnos de 12 horas).
 */
export function parseShifts(
  count: string,
  first: string,
): { ok: true; times: string[] } | { ok: false; message: string } {
  const shifts = Number(count);
  if (!(SHIFT_COUNTS as readonly number[]).includes(shifts))
    return { ok: false, message: "Elige cuántos turnos hay al día." };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(first.trim()))
    return { ok: false, message: "Indica a qué hora empieza el primer turno (ej: 08:00)." };
  return { ok: true, times: evenShiftTimes(first.trim(), shifts) };
}

/** Primero los pendientes (esperan respuesta), luego los aprobados y al final los dados de baja. */
const statusOrder: Record<ConciergeStatus, number> = { pending: 0, approved: 1, inactive: 2, rejected: 3 };
export function sortConcierges(concierges: Concierge[]): Concierge[] {
  return concierges.toSorted(
    (a, b) => statusOrder[a.status] - statusOrder[b.status] || conciergeName(a).localeCompare(conciergeName(b), "es"),
  );
}

/**
 * Fin del turno: el próximo horario de cambio de turno después de `now`, en la zona del condominio (igual que
 * next_shift_change() en la base).
 */
export function nextShiftChange(now: Date, shiftTimes: string[], timeZone: string): Date {
  const today = localDate(now, timeZone);
  const candidates = [today, addDays(today, 1)]
    .flatMap((date) => shiftTimes.map((time) => zonedToUtc(date, time, timeZone)))
    .filter((date): date is Date => date !== null && date > now);
  return candidates.reduce(
    (first, date) => (date < first ? date : first),
    candidates[0] ?? new Date(now.getTime() + 864e5),
  );
}

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const toTime = (minutes: number) => {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/** Turnos al día que se ofrecen: 1 de 24 horas, 2 de 12, 3 de 8 o 4 de 6. */
export const SHIFT_COUNTS = [1, 2, 3, 4] as const;

/**
 * Horarios repartidos en partes iguales desde el primero, ej: 3 turnos desde las 08:00 → 08:00, 16:00 y 00:00.
 * Es la sugerencia al elegir cuántos turnos hay; después se puede ajustar cada hora.
 */
export function evenShiftTimes(first: string, count: number): string[] {
  const start = toMinutes(first);
  return Array.from({ length: count }, (_, i) => toTime(start + (i * 1440) / count));
}

/** Cada turno con su fin (el inicio del siguiente), ej: "08:00 a 20:00". Con uno solo, dura 24 horas. */
export function shiftRanges(times: string[]): { start: string; end: string }[] {
  return times.map((start, i) => ({ start, end: times[(i + 1) % times.length] }));
}

/**
 * La base guarda los horarios ordenados (ej: 02:00, 08:00, 14:00, 20:00). Para mostrarlos, el turno 1 es el
 * primero que empieza desde las 06:00 (el de la mañana), como los nombra la gente: 08:00, 14:00, 20:00, 02:00.
 */
export function morningFirst(times: string[]): string[] {
  const sorted = times.toSorted();
  const first = sorted.findIndex((time) => time >= "06:00");
  return first <= 0 ? sorted : [...sorted.slice(first), ...sorted.slice(0, first)];
}

/** Segundos hasta el próximo cambio de turno (al menos uno): lo que dura "Seguir sin identificarme". */
export function secondsUntil(now: Date, until: Date): number {
  return Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 1000));
}

/** El turno termina dentro de `SHIFT_WARNING_MINUTES` (y aún no termina): el header lo avisa. */
export function shiftEndingSoon(now: Date, endsAt: Date): boolean {
  const left = endsAt.getTime() - now.getTime();
  return left > 0 && left <= SHIFT_WARNING_MINUTES * 60_000;
}
