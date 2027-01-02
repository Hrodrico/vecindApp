import { conciergeName, morningFirst, shiftRanges } from "@/lib/concierges";
import { isNightShift } from "@/lib/concierge-shifts";
import { addDays, parseDateValue, zonedToUtc } from "@/lib/datetime";
import type { Concierge } from "@/types/content";

/**
 * * Cuándo atiende un conserje de reemplazo: un día o varios, en un turno o en todos. Se elige al avisar a la
 * * comunidad y viaja en la URL hasta el aviso y su ficha; no se guarda aparte, porque lo que vale es lo publicado.
 */
export type ReplacementPeriod = {
  /** "AAAA-MM-DD"; un solo día si son iguales. */
  from: string;
  to: string;
  /** Hora en que empieza su turno ("20:00"); null, todos. */
  shift: string | null;
};

type Params = Record<string, string | string[] | undefined>;
type Zone = { locale: string; timeZone: string };

const MAX_DAYS = 365;

/** Nombres de los campos del formulario y de la URL. */
export const REPLACEMENT_FIELDS = { from: "desde", to: "hasta", shift: "turno" } as const;

/** Lo que viene en la URL; sin un primer día válido, null. Un "hasta" que falta o es anterior queda en el mismo día. */
export function parseReplacement(params: Params, shiftTimes: string[]): ReplacementPeriod | null {
  const text = (name: string) => (typeof params[name] === "string" ? params[name] : "");
  const from = text(REPLACEMENT_FIELDS.from);
  if (!parseDateValue(from)) return null;
  const to = text(REPLACEMENT_FIELDS.to);
  const last = addDays(from, MAX_DAYS);
  const shift = text(REPLACEMENT_FIELDS.shift);
  return {
    from,
    to: !parseDateValue(to) || to < from ? from : to > last ? last : to,
    shift: shiftTimes.length > 1 && shiftTimes.includes(shift) ? shift : null,
  };
}

export function replacementQuery({ from, to, shift }: ReplacementPeriod): string {
  const { from: fromField, to: toField, shift: shiftField } = REPLACEMENT_FIELDS;
  return new URLSearchParams({ [fromField]: from, [toField]: to, ...(shift && { [shiftField]: shift }) }).toString();
}

export type ShiftOption = {
  /** Hora en que empieza, "20:00". */
  value: string;
  /** "de noche" o, con más de dos turnos al día, "de 16:00 a 00:00". */
  name: string;
  /** "20:00 a 08:00". */
  hours: string;
};

/** Los turnos del condominio, del de la mañana en adelante; con uno solo de 24 horas no hay qué elegir. */
export function shiftOptions(shiftTimes: string[], timeZone: string): ShiftOption[] {
  if (shiftTimes.length < 2) return [];
  return shiftRanges(morningFirst(shiftTimes)).map(({ start, end }) => {
    const hours = `${start} a ${end}`;
    const at = zonedToUtc("2026-01-15", start, timeZone);
    const night = at !== null && isNightShift(at, shiftTimes, timeZone);
    return { value: start, name: shiftTimes.length > 2 ? `de ${hours}` : night ? "de noche" : "de día", hours };
  });
}

/** "jueves 31 de diciembre de 2026" (sin la coma que pone el navegador). */
function longDay(day: string, locale: string, year = true): string {
  const date = new Date(`${day}T12:00:00Z`);
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(year && { year: "numeric" }),
    timeZone: "UTC",
  })
    .format(date)
    .replace(",", "");
}

/** "del 4 al 18 de enero" o "del 28 de diciembre al 4 de enero". */
function shortRange(from: string, to: string, locale: string): string {
  const format = (day: string, month: boolean) =>
    new Intl.DateTimeFormat(locale, { day: "numeric", ...(month && { month: "long" }), timeZone: "UTC" }).format(
      new Date(`${day}T12:00:00Z`),
    );
  return `del ${format(from, from.slice(0, 7) !== to.slice(0, 7))} al ${format(to, true)}`;
}

/** Para el título del aviso: "jueves 31 de diciembre" o "del 4 al 18 de enero". */
export const replacementTitle = ({ from, to }: ReplacementPeriod, locale: string) =>
  from === to ? longDay(from, locale, false) : shortRange(from, to, locale);

/** Para la frase del aviso, ej: "durante el turno de noche de hoy, jueves 31 de diciembre de 2026 (20:00 a 08:00)". */
export function replacementSentence(
  { from, to, shift }: ReplacementPeriod,
  { today, shiftTimes, locale, timeZone }: Zone & { today: string; shiftTimes: string[] },
): string {
  const options = shiftOptions(shiftTimes, timeZone);
  const chosen = options.find(({ value }) => value === shift);
  // * Con más de dos turnos, el nombre ya dice las horas.
  const hours = chosen && options.length === 2 ? ` (${chosen.hours})` : "";
  if (from !== to) {
    const range = `del ${longDay(from, locale)} al ${longDay(to, locale)}`;
    return chosen ? `${range}, en el turno ${chosen.name}${hours}` : range;
  }
  const day = longDay(from, locale);
  if (!chosen) return from === today ? `durante hoy, ${day}` : `durante el ${day}`;
  return `durante el turno ${chosen.name} ${from === today ? "de hoy, " : "del "}${day}${hours}`;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Las filas de la ficha para los vecinos. */
export function replacementRows(
  { from, to, shift }: ReplacementPeriod,
  { shiftTimes, locale, timeZone }: Zone & { shiftTimes: string[] },
): { label: string; value: string }[] {
  const options = shiftOptions(shiftTimes, timeZone);
  const chosen = options.find(({ value }) => value === shift);
  const name = chosen && (options.length === 2 ? `${capital(chosen.name)}, ${chosen.hours}` : chosen.hours);
  return [
    ...(from === to
      ? [{ label: "Día", value: capital(longDay(from, locale)) }]
      : [
          { label: "Desde", value: capital(longDay(from, locale)) },
          { label: "Hasta", value: capital(longDay(to, locale)) },
        ]),
    ...(name ? [{ label: "Turno", value: name }] : []),
  ];
}

/**
 * Días que se ve el aviso desde hoy: hasta que termina el reemplazo. Un turno que pasa la medianoche (o todos, que
 * incluyen el de la noche) termina al día siguiente.
 */
export function replacementVisibleDays({ to, shift }: ReplacementPeriod, today: string, shiftTimes: string[]): number {
  const range = shiftRanges(morningFirst(shiftTimes)).find(({ start }) => start === shift);
  const overnight = !range || (range.end <= range.start && range.end !== "00:00");
  const last = addDays(to, overnight ? 1 : 0);
  return Math.max(0, Math.round((Date.parse(last) - Date.parse(today)) / 864e5));
}

type Introduction = {
  concierge: Pick<Concierge, "firstName" | "lastName" | "kind" | "photo">;
  period: ReplacementPeriod | null;
  /** Quién firma: cada línea, ej: "Administración Condominio …" y la empresa. */
  signature: string[];
  /** Pasa "conserje" al nombre que usa el condominio. */
  t: (text: string) => string;
} & Zone & { today: string; shiftTimes: string[] };

/** El aviso que presenta a un conserje, ya escrito. Sin "don" ni "doña": la app no guarda ese dato. */
export function introductionText({ concierge, period, signature, t, ...when }: Introduction): {
  title: string;
  body: string;
} {
  const name = conciergeName(concierge);
  const replacement = concierge.kind === "replacement";
  const title = replacement ? t("Reemplazo en la conserjería") : t("Quién atiende la conserjería");
  const main = !replacement
    ? `${t("Informamos a la comunidad que")} ${name} ${t("atiende la conserjería del condominio.")}`
    : `Informamos a la comunidad que ${period ? `${replacementSentence(period, when)}, ` : ""}${name} ${t("atenderá la conserjería en calidad de reemplazo.")}`;
  return {
    title: replacement && period ? `${title}: ${replacementTitle(period, when.locale)}` : title,
    body: [
      "Estimados propietarios y residentes:",
      main,
      "Se adjunta su ficha de identificación para conocimiento de todos los residentes.",
      ["Saludos cordiales,", ...signature].join("\n"),
    ].join("\n\n"),
  };
}
