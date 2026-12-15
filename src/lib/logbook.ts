import { z } from "zod";
import { morningFirst, nextShiftChange } from "@/lib/concierges";
import { addDays, dayLabel, localDate, localTime, zonedToUtc } from "@/lib/datetime";
import { requiredText } from "@/lib/form-schemas";
import { can, type Actor } from "@/lib/roles";
import type { LogbookEntry, LogbookInput, LogbookKind, LogbookStatus } from "@/types/content";

/**
 * Reglas del libro de novedades de la caseta: reemplaza al libro de papel de cada turno. Lo escribe la conserjería y lo
 * leen la administración y los responsables del comité habilitados, nunca los vecinos. Nada se borra: quien lo
 * escribió lo corrige en su turno y lo anterior queda a la vista. La base repite cada regla.
 */

export const MAX_LOGBOOK_ACTIVITY = 200;
export const MAX_LOGBOOK_NOTES = 2000;
export const MAX_LOGBOOK_RESPONSE = 2000;
export const MAX_LOGBOOK_PHRASES = 30;
/** Se anota lo que pasó en las últimas 24 horas (la base exige lo mismo). */
export const LOGBOOK_PAST_HOURS = 24;
/** Margen para el reloj del celular, que puede ir unos minutos adelantado. */
const FUTURE_MARGIN_MS = 5 * 60_000;
/**
 * * Una hora adelantada hasta esto es un error de tipeo (a las 14:50 se escribe 15:00), no algo de ayer: solo una
 * * hora muy adelantada (a las 00:30 se anota lo de las 23:50) queda como de ayer.
 */
const AHEAD_IS_TYPO_MS = 60 * 60_000;

export const logbookKinds: LogbookKind[] = ["novelty", "complaint"];

export const logbookKindLabels: Record<LogbookKind, string> = { novelty: "Novedad", complaint: "Reclamo" };

export const logbookStatusLabels: Record<LogbookStatus, string> = { open: "Abierto", closed: "Cerrado" };

export const isLogbookKind = (value: string): value is LogbookKind => (logbookKinds as string[]).includes(value);
export const isLogbookStatus = (value: string): value is LogbookStatus => value === "open" || value === "closed";

/** Filtro "Tipo" del libro (?tipo=novedades|reclamos). */
export type LogbookFilter = "all" | LogbookKind;
export const logbookFilters: { value: LogbookFilter; slug: string | null; label: string }[] = [
  { value: "all", slug: null, label: "Todo" },
  { value: "novelty", slug: "novedades", label: "Novedades" },
  { value: "complaint", slug: "reclamos", label: "Reclamos" },
];

export function parseLogbookFilter(value: string | undefined): LogbookFilter {
  return logbookFilters.find((filter) => filter.slug !== null && filter.slug === value)?.value ?? "all";
}

export function filterLogbook(entries: LogbookEntry[], filter: LogbookFilter): LogbookEntry[] {
  return filter === "all" ? entries : entries.filter((entry) => entry.kind === filter);
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const notesSchema = z
  .string()
  .trim()
  .max(MAX_LOGBOOK_NOTES, `El detalle puede tener hasta ${MAX_LOGBOOK_NOTES} caracteres.`);

export type LogbookFields = { kind: string; time: string; activity: string; notes: string; unitId: string };
export type LogbookField = keyof LogbookFields;
export type LogbookErrors = Partial<Record<LogbookField, string>>;

export type LogbookTime = { ok: true; at: Date; yesterday: boolean } | { ok: false; error: string };

/**
 * La hora del registro: "HH:MM" de hoy o, si va más de una hora adelantada (ej: a las 00:30 se anota algo de las
 * 23:50), de ayer. Vacía, la de ahora. Unos minutos adelantada es la de hoy (el reloj); hasta una hora, un error.
 */
export function logbookTime(time: string, now: Date, timeZone: string): LogbookTime {
  if (!time) return { ok: true, at: now, yesterday: false };
  const invalid = { ok: false as const, error: "Escribe la hora como 14:30." };
  if (!TIME.test(time)) return invalid;
  const today = localDate(now, timeZone);
  const at = zonedToUtc(today, time, timeZone);
  if (!at) return invalid;
  const ahead = at.getTime() - now.getTime();
  if (ahead <= FUTURE_MARGIN_MS) return { ok: true, at, yesterday: false };
  if (ahead <= AHEAD_IS_TYPO_MS) return { ok: false, error: "Esa hora aún no llega." };
  const yesterday = zonedToUtc(addDays(today, -1), time, timeZone);
  return yesterday ? { ok: true, at: yesterday, yesterday: true } : invalid;
}

/** Bajo el campo de hora, si queda como de ayer: "Se anotará ayer, lun 14 dic." */
export function logbookTimeHint(time: string, now: Date, timeZone: string, locale: string): string | null {
  const result = logbookTime(time, now, timeZone);
  if (!result.ok || !result.yesterday) return null;
  const day = dayLabel(localDate(result.at, timeZone), localDate(now, timeZone), locale).replace(/[.,]/g, "");
  return `Se anotará ayer, ${day}.`;
}

/** Valida lo que anota la caseta. `isUnit` dice si la vivienda es del condominio. */
export function parseLogbookEntry(
  fields: LogbookFields,
  now: Date,
  timeZone: string,
  isUnit: (id: string) => boolean,
): { ok: true; input: LogbookInput } | { ok: false; errors: LogbookErrors } {
  const errors: LogbookErrors = {};
  if (!isLogbookKind(fields.kind)) errors.kind = "Elige si es una novedad o un reclamo.";
  const time = logbookTime(fields.time.trim(), now, timeZone);
  if (!time.ok) errors.time = time.error;
  const occurredAt = time.ok ? time.at : null;
  const content = parseContent(fields);
  Object.assign(errors, content.errors);
  const unitId = fields.kind === "complaint" ? fields.unitId.trim() || null : null;
  if (unitId && !isUnit(unitId)) errors.unitId = "Elige una vivienda de la lista.";
  if (Object.keys(errors).length > 0 || !occurredAt || !content.ok) return { ok: false, errors };
  return {
    ok: true,
    input: {
      kind: fields.kind as LogbookKind,
      occurredAt: occurredAt.toISOString(),
      activity: content.activity,
      notes: content.notes,
      unitId,
    },
  };
}

function parseContent(fields: Pick<LogbookFields, "activity" | "notes">) {
  const errors: LogbookErrors = {};
  const activity = requiredText("actividad", MAX_LOGBOOK_ACTIVITY).safeParse(fields.activity);
  if (!activity.success) errors.activity = activity.error.issues[0].message;
  const notes = notesSchema.safeParse(fields.notes);
  if (!notes.success) errors.notes = notes.error.issues[0].message;
  return activity.success && notes.success
    ? { ok: true as const, activity: activity.data, notes: notes.data, errors }
    : { ok: false as const, errors };
}

export type LogbookCorrection = Pick<LogbookInput, "activity" | "notes" | "unitId">;

/** Valida una corrección: lo mismo que al anotar, sin cambiar el tipo ni la hora. */
export function parseLogbookCorrection(
  fields: Pick<LogbookFields, "activity" | "notes" | "unitId">,
  kind: LogbookKind,
  isUnit: (id: string) => boolean,
): { ok: true; input: LogbookCorrection } | { ok: false; errors: LogbookErrors } {
  const content = parseContent(fields);
  const errors = { ...content.errors };
  const unitId = kind === "complaint" ? fields.unitId.trim() || null : null;
  if (unitId && !isUnit(unitId)) errors.unitId = "Elige una vivienda de la lista.";
  if (!content.ok || errors.unitId) return { ok: false, errors };
  return { ok: true, input: { activity: content.activity, notes: content.notes, unitId } };
}

/** La respuesta a un reclamo. Para cerrarlo basta la que ya tenía. */
export function parseLogbookAnswer(
  response: string,
  hadResponse: boolean,
): { ok: true; response: string } | { ok: false; error: string } {
  const text = response.trim();
  if (!text && !hadResponse) return { ok: false, error: "Escribe la respuesta." };
  if (text.length > MAX_LOGBOOK_RESPONSE)
    return { ok: false, error: `La respuesta puede tener hasta ${MAX_LOGBOOK_RESPONSE} caracteres.` };
  return { ok: true, response: text };
}

export function parseLogbookPhrase(
  text: string,
  notes = "",
): { ok: true; text: string; notes: string } | { ok: false; error: string } {
  const parsed = requiredText("frase", MAX_LOGBOOK_ACTIVITY).safeParse(text);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const detail = notes.trim();
  if (detail.length > MAX_LOGBOOK_NOTES)
    return { ok: false, error: `El detalle puede tener hasta ${MAX_LOGBOOK_NOTES} caracteres.` };
  return { ok: true, text: parsed.data, notes: detail };
}

/** Inicio del turno en que cae `at`: el último cambio de turno hasta ese momento. */
export function shiftStartAt(at: Date, shiftTimes: string[], timeZone: string): Date {
  const today = localDate(at, timeZone);
  const candidates = [addDays(today, -1), today]
    .flatMap((date) => shiftTimes.map((time) => zonedToUtc(date, time, timeZone)))
    .filter((date): date is Date => date !== null && date <= at);
  return candidates.reduce(
    (last, date) => (date > last ? date : last),
    candidates[0] ?? new Date(at.getTime() - 864e5),
  );
}

/**
 * Corrige quien lo escribió, con el mismo conserje de turno, hasta el cambio de turno: así el turno siguiente lee lo
 * que se entregó, y no algo que cambió después.
 */
export function canCorrectLogbook(
  actor: Actor & { id: string },
  entry: Pick<LogbookEntry, "authorId" | "conciergeId" | "createdAt">,
  shift: { now: Date; conciergeId: string | null; shiftTimes: string[]; timeZone: string },
): boolean {
  if (!can(actor, "logbook:write") || entry.authorId !== actor.id) return false;
  if ((entry.conciergeId ?? null) !== shift.conciergeId) return false;
  return shift.now < nextShiftChange(new Date(entry.createdAt), shift.shiftTimes, shift.timeZone);
}

export function canAnswerLogbook(actor: Actor, entry: Pick<LogbookEntry, "kind">): boolean {
  return entry.kind === "complaint" && can(actor, "logbook:answer");
}

/**
 * El día del libro va del primer turno de la mañana al del día siguiente (ej: de las 08:00 a las 08:00), así el turno
 * de noche queda en el día en que empezó.
 */
export function logbookDayRange(day: string, shiftTimes: string[], timeZone: string): { from: Date; to: Date } {
  const first = morningFirst(shiftTimes)[0] ?? "00:00";
  const from = zonedToUtc(day, first, timeZone) ?? new Date(`${day}T00:00:00Z`);
  const to = zonedToUtc(addDays(day, 1), first, timeZone) ?? new Date(from.getTime() + 864e5);
  return { from, to };
}

/** El día del libro en que cae `at` (ej: las 03:00 del martes son del lunes, si el día parte a las 08:00). */
export function logbookDayOf(at: Date, shiftTimes: string[], timeZone: string): string {
  const day = localDate(at, timeZone);
  return at < logbookDayRange(day, shiftTimes, timeZone).from ? addDays(day, -1) : day;
}

/** ?dia=AAAA-MM-DD: un día que existe y no es futuro; si no, hoy. */
export function parseLogbookDay(value: string | undefined, today: string): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return today;
  const date = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return today;
  return value > today ? today : value;
}

export type LogbookShift = {
  /** ISO UTC. */
  startsAt: string;
  endsAt: string;
  /** "08:00 a 20:00". */
  label: string;
  entries: LogbookEntry[];
};

/** Agrupa por turno, del más reciente al más antiguo; dentro de cada uno, en el orden en que pasó, como el papel. */
export function groupByShift(entries: LogbookEntry[], shiftTimes: string[], timeZone: string): LogbookShift[] {
  const shifts = new Map<string, LogbookShift>();
  for (const entry of entries) {
    const at = new Date(entry.occurredAt);
    const start = shiftStartAt(at, shiftTimes, timeZone);
    const end = nextShiftChange(at, shiftTimes, timeZone);
    const key = start.toISOString();
    const shift = shifts.get(key) ?? {
      startsAt: key,
      endsAt: end.toISOString(),
      label: `${localTime(start, timeZone)} a ${localTime(end, timeZone)}`,
      entries: [],
    };
    shift.entries.push(entry);
    shifts.set(key, shift);
  }
  return [...shifts.values()]
    .map((shift) => ({ ...shift, entries: shift.entries.toSorted((a, b) => a.occurredAt.localeCompare(b.occurredAt)) }))
    .toSorted((a, b) => b.startsAt.localeCompare(a.startsAt));
}

/** Los reclamos abiertos, del más antiguo al más nuevo: esperan respuesta. */
export function openComplaints(entries: LogbookEntry[]): LogbookEntry[] {
  return entries
    .filter((entry) => entry.kind === "complaint" && entry.status === "open")
    .toSorted((a, b) => a.occurredAt.localeCompare(b.occurredAt));
}
