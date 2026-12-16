import { addDays, isTime, localDate, localTime, parseDateValue, zonedToUtc } from "@/lib/datetime";
import { stripRichText } from "@/lib/rich-text";
import type { Downtime, DowntimeInput } from "@/types/content";

/**
 * * Modo mantención de la app (en código, `downtime`: "maintenance" es el módulo de solicitudes). Mientras dura, solo
 * * entra el super administrador; el resto llega a `DOWNTIME_PATH`. Se programa con aviso previo o
 * * se enciende al instante.
 */

/** Página que ve todo el resto durante la mantención (no `/mantencion`: redirige a las solicitudes). */
export const DOWNTIME_PATH = "/en-mantencion";
/** Donde el super administrador la programa, la enciende o la apaga. */
export const DOWNTIME_ADMIN_HREF = "/administracion/modo-mantencion";
/** Aviso previo oculto con la X: "<id>:<día local>", vale hasta el día siguiente. */
export const DISMISSED_DOWNTIME_COOKIE = "dismissed_downtime";

/** Con cuántos días de anticipación aparece el aviso fijo a la comunidad (la base repite la lista). */
export const NOTICE_DAY_OPTIONS = [1, 2, 3, 7] as const;
export const DEFAULT_NOTICE_DAYS = 2;
/** El motivo admite formato (viñetas, negrita): cabe una lista corta. */
export const MAX_REASON_LENGTH = 500;
/** Una programada dura hasta 24 horas (la base lo exige). */
export const MAX_DOWNTIME_HOURS = 24;

/** Texto cuando no se escribe un motivo. */
export const DEFAULT_REASON = "Trabajos de mejora y mantención.";

/**
 * El motivo para mostrar con `RichText`: si es una sola frase, con su punto final ("Mejoras en Encomiendas."); una
 * lista queda tal cual. Sin motivo, el texto estándar.
 */
export function reasonText(reason: string | null): string {
  if (!reason) return DEFAULT_REASON;
  return reason.includes("\n") || /[.!?…:]$/.test(reason) ? reason : `${reason}.`;
}

/** El motivo en una línea, sin las marcas, para la campana: "• Módulo de Mantención • Módulo de Encomiendas". */
export function reasonLine(reason: string): string {
  return stripRichText(reason)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join(" ");
}

/** Saltos de línea de cualquier sistema, sin espacios sobrantes al final ni más de una línea en blanco seguida. */
function cleanReason(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * * `none`: no hay o ya terminó. `scheduled`: programada, aún sin aviso. `notice`: el aviso fijo se ve.
 * * `active`: en curso, solo entra el super administrador.
 */
export type DowntimeStage = "none" | "scheduled" | "notice" | "active";

export function downtimeStage(downtime: Downtime | null, now: Date, timeZone: string): DowntimeStage {
  if (!downtime) return "none";
  const startsAt = new Date(downtime.startsAt);
  if (downtime.endsAt && new Date(downtime.endsAt) <= now) return "none";
  if (startsAt <= now) return "active";
  const firstDay = addDays(localDate(startsAt, timeZone), -downtime.noticeDays);
  return downtime.noticeDays > 0 && localDate(now, timeZone) >= firstDay ? "notice" : "scheduled";
}

export const isDowntimeActive = (downtime: Downtime | null, now: Date, timeZone: string) =>
  downtimeStage(downtime, now, timeZone) === "active";

/** El aviso se oculta con la X hasta el día siguiente, salvo el día de la mantención. */
export function canDismissNotice(downtime: Downtime, now: Date, timeZone: string): boolean {
  return localDate(now, timeZone) !== localDate(new Date(downtime.startsAt), timeZone);
}

/** Valor de la cookie al ocultarlo hoy. */
export const dismissedValue = (downtimeId: string, now: Date, timeZone: string) =>
  `${downtimeId}:${localDate(now, timeZone)}`;

export function noticeDismissed(cookie: string | undefined, downtime: Downtime, now: Date, timeZone: string): boolean {
  return canDismissNotice(downtime, now, timeZone) && cookie === dismissedValue(downtime.id, now, timeZone);
}

type Format = { locale: string; timeZone: string };

/** "sábado 20 de diciembre". */
function longDay(date: Date, { locale, timeZone }: Format): string {
  // * Sin la coma que pone Intl tras el día de la semana ("sábado, 19 de diciembre").
  return new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone })
    .format(date)
    .replace(",", "");
}

/**
 * Cuándo: "el sábado 20 de diciembre de 22:00 a 23:00", "desde el sábado 20 de diciembre a las 23:00 hasta el domingo
 * 21 de diciembre a las 01:00" o, encendida a mano, "desde el sábado 20 de diciembre a las 22:00".
 */
export function downtimeWindow(downtime: Pick<Downtime, "startsAt" | "endsAt">, format: Format): string {
  const start = new Date(downtime.startsAt);
  const from = longDay(start, format);
  const startTime = localTime(start, format.timeZone);
  if (!downtime.endsAt) return `desde el ${from} a las ${startTime}`;
  const end = new Date(downtime.endsAt);
  const endTime = localTime(end, format.timeZone);
  if (localDate(start, format.timeZone) === localDate(end, format.timeZone))
    return `el ${from} de ${startTime} a ${endTime}`;
  return `desde el ${from} a las ${startTime} hasta el ${longDay(end, format)} a las ${endTime}`;
}

/** Cuándo termina: "a las 23:00" si es hoy o "el domingo, 20 de diciembre a las 01:00". */
export function endLabel(endsAt: string, now: Date, format: Format): string {
  const end = new Date(endsAt);
  const time = localTime(end, format.timeZone);
  return localDate(end, format.timeZone) === localDate(now, format.timeZone)
    ? `a las ${time}`
    : `el ${longDay(end, format)} a las ${time}`;
}

/** Hasta cuándo, en la página de mantención: "Volvemos a las 23:00." o "Volvemos lo antes posible.". */
export function backAt(downtime: Pick<Downtime, "endsAt">, now: Date, format: Format): string {
  return downtime.endsAt ? `Volvemos ${endLabel(downtime.endsAt, now, format)}.` : "Volvemos lo antes posible.";
}

export type DowntimeField = "date" | "start" | "end" | "noticeDays" | "reason";

export type ParsedDowntime =
  { ok: true; input: DowntimeInput } | { ok: false; errors: Partial<Record<DowntimeField, string>> };

/**
 * Valida la mantención programada: día, hora de inicio y de término (si termina a una hora menor o igual, es al día
 * siguiente: "23:00 a 01:00"), días de aviso y motivo opcional. Debe empezar más adelante.
 */
export function parseDowntime(get: (field: DowntimeField) => string, now: Date, timeZone: string): ParsedDowntime {
  const errors: Partial<Record<DowntimeField, string>> = {};
  const date = get("date").trim();
  const start = get("start").trim();
  const end = get("end").trim();
  const noticeDays = Number(get("noticeDays"));
  const reason = cleanReason(get("reason"));

  if (!parseDateValue(date)) errors.date = "Elige el día.";
  if (!isTime(start)) errors.start = "Escribe la hora de inicio, ej: 22:00.";
  if (!isTime(end)) errors.end = "Escribe la hora de término, ej: 23:00.";
  if (!(NOTICE_DAY_OPTIONS as readonly number[]).includes(noticeDays)) errors.noticeDays = "Elige cuándo avisar.";
  if (reason.length > MAX_REASON_LENGTH) errors.reason = `Usa hasta ${MAX_REASON_LENGTH} caracteres.`;
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const startsAt = zonedToUtc(date, start, timeZone);
  const endsAt = zonedToUtc(end > start ? date : addDays(date, 1), end, timeZone);
  if (!startsAt || !endsAt) return { ok: false, errors: { date: "Elige el día." } };
  if (startsAt <= now) return { ok: false, errors: { start: "Debe empezar más adelante." } };
  return {
    ok: true,
    input: {
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      noticeDays,
      reason: reason || null,
    },
  };
}

/** Motivo opcional al encender ahora. */
export function parseReason(raw: string): { ok: true; reason: string | null } | { ok: false; message: string } {
  const reason = cleanReason(raw);
  if (reason.length > MAX_REASON_LENGTH) return { ok: false, message: `Usa hasta ${MAX_REASON_LENGTH} caracteres.` };
  return { ok: true, reason: reason || null };
}

/** "2 días antes" o "1 día antes". */
export const noticeDaysLabel = (days: number) => `${days} ${days === 1 ? "día" : "días"} antes`;
