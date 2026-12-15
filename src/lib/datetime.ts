/**
 * Fechas y horas en la zona horaria del condominio. El servidor corre en UTC (Vercel), así que
 * todo cálculo de "hoy" o de una hora local pasa por aquí con la `timeZone` de la config.
 */

/** Partes de fecha y hora locales de un instante en una zona horaria. */
function zonedParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

/** Diferencia en minutos entre la hora local de la zona y UTC en ese instante. */
function offsetMinutes(date: Date, timeZone: string) {
  const p = zonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60_000);
}

/** Fecha local ("2026-11-30") de un instante en la zona dada. */
export function localDate(date: Date, timeZone: string): string {
  const p = zonedParts(date, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Hora local ("18:30") de un instante en la zona dada. */
export function localTime(date: Date, timeZone: string): string {
  const p = zonedParts(date, timeZone);
  return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

/**
 * Convierte una fecha y hora locales del condominio ("2026-11-30", "18:30") en un instante UTC.
 * Devuelve null si el formato no es válido.
 */
export function zonedToUtc(date: string, time: string, timeZone: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const [year, month, day, hour, minute] = [d[1], d[2], d[3], t[1], t[2]].map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  // * Dos pasadas: el desfase puede cambiar justo en el cambio de horario.
  let utc = wall - offsetMinutes(new Date(wall), timeZone) * 60_000;
  utc = wall - offsetMinutes(new Date(utc), timeZone) * 60_000;
  return new Date(utc);
}

/** Suma días a una fecha local ("2026-11-30" + 1 → "2026-12-01"). */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Redondea un instante hacia abajo al bloque de `minutes` minutos. */
export function floorToSlot(date: Date, minutes: number): Date {
  const size = minutes * 60_000;
  return new Date(Math.floor(date.getTime() / size) * size);
}

/** Etiqueta de un día relativa a hoy: "Hoy", "Mañana" o "mié 3 dic". */
export function dayLabel(date: string, today: string, locale: string): string {
  if (date === today) return "Hoy";
  if (date === addDays(today, 1)) return "Mañana";
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
    Date.UTC(year, month - 1, day),
  );
}

/** Rango legible de una reserva: "Hoy, 18:00 – 22:00" o "Mañana, 23:00 – 01:00 (+1)". */
export function formatRange(start: Date, end: Date, now: Date, locale: string, timeZone: string): string {
  const today = localDate(now, timeZone);
  const startDay = localDate(start, timeZone);
  const endDay = localDate(end, timeZone);
  const nextDay = endDay !== startDay ? " (+1)" : "";
  return `${dayLabel(startDay, today, locale)}, ${localTime(start, timeZone)} – ${localTime(end, timeZone)}${nextDay}`;
}

/** Duración legible: 30 → "30 min", 90 → "1 h 30 min", 120 → "2 h". */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** Instante en que empieza el día local de `date` (00:00 en la zona del condominio), en UTC. */
export function startOfLocalDay(date: Date, timeZone: string): Date {
  const start = zonedToUtc(localDate(date, timeZone), "00:00", timeZone);
  if (!start) throw new Error(`No se pudo calcular el inicio del día en ${timeZone}.`);
  return start;
}

/** Momento legible relativo a hoy: "Hoy, 10:15", "Mañana, 09:00" o "lun 1 dic, 09:00". */
export function formatMoment(date: Date, now: Date, locale: string, timeZone: string): string {
  return `${dayLabel(localDate(date, timeZone), localDate(now, timeZone), locale)}, ${localTime(date, timeZone)}`;
}

/** Hora de 24 horas ("08:00", "23:59"), la misma regla en el navegador (`pattern`) y en el servidor. */
export const TIME_PATTERN = "([01]\\d|2[0-3]):[0-5]\\d";
const TIME = new RegExp(`^${TIME_PATTERN}$`);

export function isTime(value: string): boolean {
  return TIME.test(value);
}

/**
 * Lo que se escribe en un campo de hora, siempre en 24 horas: solo cifras que pueden ser una hora y los dos puntos
 * solos ("1430" → "14:30", "9" → "09", "1:30" → "01:30"). Una cifra que no calza (ej: un 7 después del 2) no se
 * escribe, así nunca queda "25:70".
 */
export function timeInput(raw: string): string {
  const colon = raw.indexOf(":");
  const digits = (text: string) => text.replace(/\D/g, "");
  let hours = colon >= 0 ? digits(raw.slice(0, colon)) : digits(raw);
  let minutes = colon >= 0 ? digits(raw.slice(colon + 1)) : "";
  if (colon < 0) {
    if (hours !== "" && Number(hours[0]) > 2) hours = `0${hours}`;
    minutes = hours.slice(2);
    hours = hours.slice(0, 2);
  } else if (hours.length === 1) {
    hours = `0${hours}`;
  }
  hours = hours.slice(0, 2);
  if (hours.length === 2 && Number(hours) > 23) hours = hours[0];
  minutes = minutes.slice(0, 2);
  if (minutes !== "" && Number(minutes[0]) > 5) minutes = "";
  if (hours.length < 2) return hours;
  return minutes !== "" || colon >= 0 ? `${hours}:${minutes}` : hours;
}

/** Al salir del campo: una hora sin minutos se completa ("14" → "14:00", "14:" → "14:00", "14:3" → "14:30"). */
export function completeTime(value: string): string {
  if (/^\d{2}:?$/.test(value)) return `${value.slice(0, 2)}:00`;
  if (/^\d{2}:\d$/.test(value)) return `${value}0`;
  return value;
}

/** Fecha de un campo ("2026-12-15") en partes; null si no es una fecha que exista. */
export function parseDateValue(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { year, month, day };
}

/** Fecha de un campo como se lee en él: "lun 15 dic 2026" (sin la zona horaria: es un día, no un instante). */
export function formatDateValue(value: string, locale: string): string {
  const parts = parseDateValue(value);
  if (!parts) return "";
  const text = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(Date.UTC(parts.year, parts.month - 1, parts.day)));
  return text.replace(/[.,]/g, "").replace(/\s+de\s+/g, " ");
}

/** Un mes "AAAA-MM" como se lee: "Marzo 2023" (vacío si no es un mes). */
export function formatMonthValue(value: string, locale: string): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value);
  if (!match) return "";
  const month = new Intl.DateTimeFormat(locale, { timeZone: "UTC", month: "long" }).format(
    new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1)),
  );
  return `${month.charAt(0).toUpperCase()}${month.slice(1)} ${match[1]}`;
}
