import {
  indicatorMonths,
  type IndicatorConciergeRow,
  type IndicatorData,
  type IndicatorRow,
  type IndicatorUnitRow,
} from "@/lib/indicators";

/**
 * * Indicadores de ejemplo para el modo demo: 12 meses con números que se ven reales y son siempre los mismos
 * * (un generador con semilla, sin Math.random()), así las capturas y los E2E no cambian entre ejecuciones.
 * * En el modo demo no hay base que los calcule: los datos de demo.ts son unos pocos días, no un año.
 */
type DemoContext = {
  now: Date;
  timeZone: string;
  unitIds: string[];
  categories: string[];
  /** Los conserjes de demo.ts, para las horas por conserje. */
  concierges?: { id: string; name: string }[];
};

/** Generador con semilla (mulberry32). */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function demoIndicators({
  now,
  timeZone,
  unitIds,
  categories,
  concierges = [],
}: DemoContext): Omit<IndicatorData, "mine"> {
  const months = indicatorMonths(now, timeZone);
  const rows: IndicatorRow[] = [];
  const units: IndicatorUnitRow[] = [];
  const unitCount = Math.max(1, unitIds.length);
  const push = (month: string, metric: IndicatorRow["metric"], value: number, dimension = "") => {
    if (value > 0) rows.push({ month, metric, dimension, value: Math.round(value) });
  };

  months.forEach((month, index) => {
    const random = seeded(index + 1);
    const around = (base: number, spread = 0.25) => base * (1 - spread + random() * spread * 2);
    // * El mes en curso va a medias; diciembre y enero tienen más visitas (fiestas y vacaciones).
    const partial = index === months.length - 1 ? 0.6 : 1;
    const season = ["12", "01", "02"].includes(month.slice(5, 7)) ? 1.3 : 1;
    const scale = partial * season;

    const reservations = around(unitCount * 1.6 * scale);
    push(month, "parking.reservations", reservations);
    push(month, "parking.minutes", reservations * around(190, 0.15));
    [1, 2, 3, 4, 5, 6, 7].forEach((day) =>
      push(month, "parking.by_weekday", (reservations * (day >= 5 ? 0.22 : 0.08)) / 1.06, String(day)),
    );
    [10, 12, 14, 16, 18, 19, 20, 21].forEach((hour) =>
      push(month, "parking.by_hour", (reservations * (hour >= 18 ? 0.18 : 0.07)) / 1.08, String(hour)),
    );
    push(month, "parking.staff_cancelled", around(2 * scale, 0.5));

    const visits = around(unitCount * 5 * scale);
    push(month, "visitors.entries", visits * 0.55, "visit");
    push(month, "visitors.entries", visits * 0.15, "contractor");
    push(month, "visitors.entries", visits * 0.22, "delivery");
    push(month, "visitors.entries", visits * 0.08, "ride");
    [9, 11, 13, 15, 17, 19, 20, 21].forEach((hour) =>
      push(month, "visitors.by_hour", (visits * (hour >= 19 ? 0.2 : 0.08)) / 1.08, String(hour)),
    );
    push(month, "visitors.unidentified", visits * 0.04);
    push(month, "visitors.overstays", around(3 * scale, 0.5));

    const parcels = around(unitCount * 2.2 * partial * (month.slice(5, 7) === "12" ? 1.5 : 1));
    push(month, "parcels.received", parcels);
    push(month, "parcels.delivered", parcels * 0.95);
    push(month, "parcels.delivery_hours", parcels * 0.95 * around(20, 0.3));

    const novelties = around(140 * partial, 0.1);
    const complaints = around(6 * partial, 0.4);
    push(month, "logbook.novelties", novelties);
    push(month, "logbook.complaints", complaints);
    push(month, "logbook.complaints_answered", complaints * 0.8);
    push(month, "logbook.response_hours", complaints * 0.8 * around(30, 0.3));

    const announcements = around(8 * partial, 0.3);
    push(month, "announcements.published", announcements * 0.4, "works");
    push(month, "announcements.published", announcements * 0.3, "service");
    push(month, "announcements.published", announcements * 0.1, "lost_found");
    push(month, "announcements.published", announcements * 0.2, "notice");
    push(month, "announcements.target_units", Math.round(announcements) * unitCount);
    push(month, "announcements.read_units", Math.round(announcements) * unitCount * around(0.62 + index * 0.01, 0.08));

    const actions = around(600 * partial, 0.1);
    push(month, "concierge.actions", actions);
    push(month, "concierge.unidentified", actions * Math.max(0.03, 0.3 - index * 0.025));

    const reported = around(9 * partial, 0.35);
    categories.forEach((category, position) =>
      push(
        month,
        "maintenance.reported",
        reported * (position === 0 ? 0.35 : 0.65 / Math.max(1, categories.length - 1)),
        category,
      ),
    );
    push(month, "maintenance.reported_scope", reported * 0.75, "common");
    push(month, "maintenance.reported_scope", reported * 0.25, "unit");
    const resolved = reported * 0.85;
    push(month, "maintenance.resolved", resolved);
    push(month, "maintenance.resolved_hours", resolved * 0.2, "urgent:30");
    push(month, "maintenance.resolved_hours", resolved * 0.05, "urgent:60");
    push(month, "maintenance.resolved_hours", resolved * 0.55, "normal:96");
    push(month, "maintenance.resolved_hours", resolved * 0.2, "normal:240");
    push(month, "maintenance.cost", around(180_000 * partial, 0.5));

    push(month, "wall.posts", around(5 * partial, 0.4));
    push(month, "wall.likes", around(70 * partial, 0.3));
    push(month, "wall.comments", around(18 * partial, 0.4));
    push(month, "app.active_units", Math.min(unitCount, around(unitCount * (0.45 + index * 0.035), 0.05)));

    // * Detalle por vivienda: el total del mes repartido, con unas pocas casas que usan más.
    const share = (metric: IndicatorUnitRow["metric"], total: number) => {
      const weights = unitIds.map((_, position) => (position % 7 === 0 ? 4 : 1) * (0.5 + random()));
      const sum = weights.reduce((a, b) => a + b, 0);
      unitIds.forEach((unitId, position) => {
        const value = Math.round((total * weights[position]) / sum);
        if (value > 0) units.push({ month, unitId, metric, value });
      });
    };
    share("parking.reservations", reservations);
    share("visitors.entries", visits);
    share("parcels.received", parcels);
  });

  // * Como los plazos por defecto: 18 meses las reservas y visitas, 6 las encomiendas.
  const detailFrom = { parking: months[0], visitors: months[0], parcels: months[6], maintenance: months[0] };
  return {
    rows,
    snapshot: [
      { metric: "app.units", dimension: "", value: unitIds.length },
      { metric: "app.never_units", dimension: "", value: Math.round(unitIds.length * 0.12) },
      { metric: "pets.by_species", dimension: "dog", value: 18 },
      { metric: "pets.by_species", dimension: "cat", value: 9 },
      { metric: "pets.by_species", dimension: "rabbit", value: 1 },
    ],
    // * Como en la base: sin detalle en los meses que ya perdieron datos por el plazo de conservación.
    units: units.filter((row) => row.month >= detailFrom[row.metric.split(".")[0] as keyof typeof detailFrom]),
    detailFrom,
    concierges: demoConciergeHours(months.slice(-2), concierges),
  };
}

/**
 * * Horas y turnos de ejemplo del último mes cerrado y del en curso (a medias): turnos de 12 horas, algunos cortados
 * * con "Cambiar de conserje", y el primero de la lista con más turnos, para que el gráfico tenga un primero claro.
 */
function demoConciergeHours(months: string[], concierges: { id: string; name: string }[]): IndicatorConciergeRow[] {
  return months.flatMap((month, monthIndex) => {
    const partial = monthIndex === months.length - 1 ? 0.6 : 1;
    return concierges.map((concierge, index) => {
      const random = seeded(200 + monthIndex * 10 + index);
      const shifts = Math.max(1, Math.round((index === 0 ? 14 : 6 + random() * 6) * partial));
      const minutes = Math.round(shifts * 12 * 60 * (0.85 + random() * 0.15));
      return { month, conciergeId: concierge.id, name: concierge.name, shifts, minutes };
    });
  });
}
