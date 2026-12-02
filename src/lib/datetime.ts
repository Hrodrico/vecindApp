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
