import { localDate } from "@/lib/datetime";
import { can, type Actor } from "@/lib/roles";

/**
 * * Indicadores: totales del condominio por mes. La base los calcula (indicator_months, recalculada cada hora) y
 * * aquí se arman las series, los porcentajes, las frases de "Lo que cambió" y el CSV, sin I/O.
 */

/** Lo que se cuenta. Igual que metric en la base. */
export type IndicatorMetric =
  | "parking.reservations"
  | "parking.minutes"
  | "parking.by_weekday"
  | "parking.by_hour"
  | "parking.staff_cancelled"
  | "visitors.entries"
  | "visitors.by_hour"
  | "visitors.unidentified"
  | "visitors.overstays"
  | "parcels.received"
  | "parcels.delivered"
  | "parcels.delivery_hours"
  | "logbook.novelties"
  | "logbook.complaints"
  | "logbook.complaints_answered"
  | "logbook.response_hours"
  | "announcements.published"
  | "announcements.target_units"
  | "announcements.read_units"
  | "concierge.actions"
  | "concierge.unidentified"
  | "maintenance.reported"
  | "maintenance.reported_scope"
  | "maintenance.resolved"
  | "maintenance.resolved_hours"
  | "maintenance.cost"
  | "wall.posts"
  | "wall.likes"
  | "wall.comments"
  | "app.active_units";

/** Lo que no es por mes sino de hoy. */
export type IndicatorSnapshotMetric = "pets.by_species" | "app.units" | "app.never_units";

/** Un total del mes. `month`: "AAAA-MM-01". `dimension` lo separa (ej: la categoría); vacío si no. */
export type IndicatorRow = { month: string; metric: IndicatorMetric; dimension: string; value: number };
export type IndicatorSnapshotRow = { metric: IndicatorSnapshotMetric; dimension: string; value: number };
/** Detalle por vivienda (solo la administración), desde los datos originales. */
export type IndicatorUnitRow = { month: string; unitId: string; metric: IndicatorUnitMetric; value: number };
export type IndicatorUnitMetric =
  | "parking.reservations"
  | "parking.minutes"
  | "visitors.entries"
  | "visitors.overstays"
  | "parcels.received"
  | "maintenance.reported";

export type IndicatorDetailArea = "parking" | "visitors" | "parcels" | "maintenance";

export type IndicatorData = {
  rows: IndicatorRow[];
  snapshot: IndicatorSnapshotRow[];
  units: IndicatorUnitRow[];
  /** Primer mes con detalle por vivienda en cada área ("AAAA-MM-01"): lo anterior se borró por plazo. */
  detailFrom: Partial<Record<IndicatorDetailArea, string>>;
  /** Horas y turnos de cada conserje en el último mes cerrado y en el en curso (solo la administración). */
  concierges: IndicatorConciergeRow[];
  /** "Tu vivienda": lo de quien mira, en el mes en curso y en el anterior. */
  mine: IndicatorMineRow[];
};

/**
 * * "Tu vivienda": lo de quien mira, por mes. `unit.*` es de la vivienda activa (igual para toda la casa, desde que la
 * * persona vive ahí); `own.*`, solo de la persona (sus encomiendas como destinataria y las solicitudes que reportó).
 */
export type IndicatorMineMetric =
  "unit.visits" | "unit.reservations" | "unit.parking_minutes" | "own.parcels" | "own.requests";
export type IndicatorMineRow = { month: string; metric: IndicatorMineMetric; value: number };

/** De quién son los datos de "Tu vivienda" (el modo demo los filtra con esto; la base, con la sesión). */
export type IndicatorViewer = { personId: string; unitId: string | null; holderUnitIds: string[] };

/** Favoritos por persona, en su inicio. ! La base repite el número en set_indicator_favorite(). */
export const MAX_INDICATOR_FAVORITES = 4;
export const FAVORITES_FULL_MESSAGE = `Puedes tener hasta ${MAX_INDICATOR_FAVORITES} favoritos: quita uno para agregar otro.`;

/** La clave de un favorito: "área:indicador" (ej: "solicitudes:reportadas"), la misma restricción de la base. */
export function favoriteKey(sectionId: string, itemId: string): string {
  return `${sectionId}:${itemId}`;
}

export function isFavoriteKey(value: unknown): value is string {
  return typeof value === "string" && value.length <= 80 && /^[a-z-]+:[a-z0-9._-]+$/.test(value);
}

/** Un conserje en un mes: sus turnos y los minutos que estuvo identificado. */
export type IndicatorConciergeRow = {
  month: string;
  conciergeId: string;
  name: string;
  shifts: number;
  minutes: number;
};

export const INDICATOR_MONTHS = 12;

const staffOnly: IndicatorMetric[] = [
  "concierge.actions",
  "concierge.unidentified",
  "visitors.overstays",
  "parking.staff_cancelled",
];
const complaintMetrics: IndicatorMetric[] = [
  "logbook.complaints",
  "logbook.complaints_answered",
  "logbook.response_hours",
];

const isManagement = (actor: Actor) => actor.role === "admin" || actor.role === "superadmin";
/** Un integrante del comité bloqueado vale como vecino (como has_any_role() en la base). */
const isCommittee = (actor: Actor & { blocked?: boolean }) => actor.role === "committee" && !actor.blocked;

/**
 * * Si el perfil ve ese indicador. ! La base repite la regla en can_view_indicator(): cambiar ambas.
 * * Vecinos: estacionamientos y solicitudes sin costos. Comité: todo en totales, salvo lo de la administración; los
 * * costos si gestiona la mantención y los reclamos si lee el libro. Administración: todo. Conserjería: nada.
 */
export function canViewIndicator(actor: Actor & { blocked?: boolean }, metric: IndicatorMetric): boolean {
  if (isManagement(actor)) return true;
  if (isCommittee(actor)) {
    if (staffOnly.includes(metric)) return false;
    if (metric === "maintenance.cost") return can(actor, "maintenance:manage");
    if (complaintMetrics.includes(metric)) return can(actor, "logbook:view");
    return true;
  }
  if (actor.role === "concierge") return false;
  if (metric === "parking.staff_cancelled" || metric === "maintenance.cost") return false;
  return metric.startsWith("parking.") || metric.startsWith("maintenance.");
}

/** El uso de la app y el censo de mascotas: el comité y la administración. */
export function canViewSnapshot(actor: Actor & { blocked?: boolean }): boolean {
  return isManagement(actor) || isCommittee(actor);
}

/** Los últimos `count` meses hasta el de `now`, del más antiguo al actual ("AAAA-MM-01"). */
export function indicatorMonths(now: Date, timeZone: string, count = INDICATOR_MONTHS): string[] {
  const [year, month] = localDate(now, timeZone).split("-").map(Number);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - (count - 1 - index), 1));
    return date.toISOString().slice(0, 10);
  });
}

/** Nombre corto del mes ("dic") y largo ("diciembre 2026"). */
/** El mes de un instante en la zona del condominio, como local_month() en la base: "AAAA-MM-01". */
export function monthOf(iso: string, timeZone: string): string {
  return `${localDate(new Date(iso), timeZone).slice(0, 7)}-01`;
}

export function monthLabel(month: string, locale: string, style: "short" | "long" = "short"): string {
  const date = new Date(`${month}T12:00:00Z`);
  if (style === "short") {
    return new Intl.DateTimeFormat(locale, { timeZone: "UTC", month: "short" }).format(date).replace(".", "");
  }
  return new Intl.DateTimeFormat(locale, { timeZone: "UTC", month: "long", year: "numeric" })
    .format(date)
    .replace(" de ", " ");
}

/** Suma de un indicador en cada mes (con dimensión, solo esa). */
export function monthlyValues(rows: IndicatorRow[], metric: IndicatorMetric, months: string[], dimension?: string) {
  return months.map((month) =>
    rows
      .filter(
        (row) =>
          row.metric === metric && row.month === month && (dimension === undefined || row.dimension === dimension),
      )
      .reduce((total, row) => total + row.value, 0),
  );
}

/** Suma por dimensión en los meses dados, de mayor a menor. */
export function totalsByDimension(rows: IndicatorRow[], metric: IndicatorMetric, months: string[]) {
  const totals = new Map<string, number>();
  for (const row of rows) {
    if (row.metric !== metric || !months.includes(row.month)) continue;
    totals.set(row.dimension, (totals.get(row.dimension) ?? 0) + row.value);
  }
  return [...totals.entries()].map(([dimension, value]) => ({ dimension, value })).sort((a, b) => b.value - a.value);
}

/** Variación en porcentaje entre dos meses; null si el anterior es 0 (no hay con qué comparar). */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/** Porcentaje entero, o null sin base. */
export const ratio = (part: number, total: number): number | null =>
  total > 0 ? Math.round((part / total) * 100) : null;

/**
 * * Ocupación de los estacionamientos de visitas: minutos reservados sobre los minutos disponibles del mes (todos los
 * * estacionamientos, todo el día). En el mes en curso cuenta solo hasta ahora, para no comparar con días que faltan.
 */
export function occupancy(
  minutes: number,
  month: string,
  spotCount: number,
  now: Date,
  timeZone: string,
): number | null {
  const [year, monthNumber] = month.split("-").map(Number);
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const isCurrent = localDate(now, timeZone).slice(0, 7) === month.slice(0, 7);
  const elapsedDays = isCurrent ? Number(localDate(now, timeZone).slice(8, 10)) : days;
  return ratio(minutes, spotCount * elapsedDays * 24 * 60);
}

/** Solicitudes resueltas en el mes dentro del plazo de su prioridad, desde las horas que guarda la base. */
export function resolvedWithinDue(rows: IndicatorRow[], month: string, dueHours: Record<string, number>) {
  let onTime = 0;
  let total = 0;
  let hours = 0;
  for (const row of rows) {
    if (row.metric !== "maintenance.resolved_hours" || row.month !== month) continue;
    const [priority, rawHours] = row.dimension.split(":");
    const value = Number(rawHours);
    total += row.value;
    hours += value * row.value;
    if (dueHours[priority] !== undefined && value <= dueHours[priority]) onTime += row.value;
  }
  return { onTime, total, percent: ratio(onTime, total), averageDays: total > 0 ? hours / total / 24 : null };
}

/** El valor más alto, para los gráficos; nunca 0 (evita dividir por cero). */
export const chartMax = (values: (number | null)[]) => Math.max(1, ...values.map((value) => value ?? 0));

export type Highlight = { metric: IndicatorMetric; text: string };

/**
 * * "Lo que cambió": compara el último mes cerrado con el anterior (el en curso aún no termina) y elige los cambios
 * * más grandes, de 3 a 5. Solo con una base mínima, para no decir "subió 100 %" con 1 contra 2.
 */
export function highlights(
  rows: IndicatorRow[],
  months: string[],
  locale: string,
  names: Partial<Record<IndicatorMetric, string>>,
  limit = 5,
): Highlight[] {
  if (months.length < 3) return [];
  const last = months[months.length - 2];
  const before = months[months.length - 3];
  const lastName = monthLabel(last, locale, "long").split(" ")[0];
  const beforeName = monthLabel(before, locale, "long").split(" ")[0];
  const candidates = (Object.keys(names) as IndicatorMetric[]).flatMap((metric) => {
    const [current, previous] = [last, before].map((month) =>
      rows.filter((row) => row.metric === metric && row.month === month).reduce((sum, row) => sum + row.value, 0),
    );
    const change = percentChange(current, previous);
    if (change === null || Math.abs(change) < 10 || Math.max(current, previous) < 5) return [];
    const verb = change > 0 ? "subieron" : "bajaron";
    return [
      {
        metric,
        weight: Math.abs(change),
        text: `En ${lastName}, ${names[metric]} ${verb} ${Math.abs(change)} % respecto de ${beforeName} (${current} contra ${previous}).`,
      },
    ];
  });
  return candidates
    .sort((a, b) => b.weight - a.weight)
    .slice(0, limit)
    .map(({ metric, text }) => ({ metric, text }));
}

/** Una línea del CSV: comillas si hace falta y las de adentro duplicadas. */
const csvCell = (value: string | number) => {
  const text = String(value);
  return /[",;\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** Una fila del CSV: el indicador y su opción (vacía si no tiene). */
export type IndicatorCsvKey = { metric: IndicatorMetric; dimension: string };

/**
 * * CSV de los meses dados: una fila por indicador y opción de `keys`, una columna por mes; lo que no tiene registros
 * * en un mes va en cero. Con punto y coma, que es lo que Excel en español abre en columnas, y con BOM para que lea
 * * bien las tildes.
 */
export function indicatorsCsv(
  rows: IndicatorRow[],
  keys: IndicatorCsvKey[],
  months: string[],
  locale: string,
  label: (metric: IndicatorMetric, dimension: string) => string,
): string {
  const lines = keys
    .map(({ metric, dimension }) => [label(metric, dimension), ...monthlyValues(rows, metric, months, dimension)])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0]), locale));
  const header = ["Indicador", ...months.map((month) => monthLabel(month, locale, "long"))];
  return `\uFEFF${[header, ...lines].map((line) => line.map(csvCell).join(";")).join("\r\n")}\r\n`;
}

/** Viviendas con más uso de un indicador en los meses dados (detalle de la administración). */
export function topUnits(units: IndicatorUnitRow[], metric: IndicatorUnitMetric, months: string[], limit = 5) {
  const totals = new Map<string, number>();
  for (const row of units) {
    if (row.metric !== metric || !months.includes(row.month)) continue;
    totals.set(row.unitId, (totals.get(row.unitId) ?? 0) + row.value);
  }
  return [...totals.entries()]
    .map(([unitId, value]) => ({ unitId, value }))
    .sort((a, b) => b.value - a.value || a.unitId.localeCompare(b.unitId))
    .slice(0, limit);
}
