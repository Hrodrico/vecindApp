import { announcementKindLabels, announcementKinds } from "@/lib/announcements";
import {
  canViewIndicator,
  canViewSnapshot,
  highlights,
  monthLabel,
  monthlyValues,
  occupancy,
  percentChange,
  ratio,
  resolvedWithinDue,
  topUnits,
  totalsByDimension,
  favoriteKey,
  type IndicatorCsvKey,
  type IndicatorData,
  type IndicatorDetailArea,
  type IndicatorMineMetric,
  type IndicatorMetric,
  type IndicatorUnitMetric,
} from "@/lib/indicators";
import { moduleHrefs } from "@/lib/navigation";
import { petSpeciesLabels } from "@/lib/pets";
import type { Actor } from "@/lib/roles";
import { can } from "@/lib/roles";
import { visitorKindLabels, visitorKinds } from "@/lib/visitors";
import { shortName } from "@/lib/wall";
import type { BreakdownItem } from "@/components/indicators/BreakdownBars";
import { OTHER_KEY } from "@/components/indicators/DonutChart";
import type { ChartPoint } from "@/components/indicators/MonthlyChart";
import type { AnnouncementKind, PetSpecies, VisitorKind } from "@/types/content";
import type { ModuleKey } from "@/types/site";

export const INDICATORS_HREF = moduleHrefs.indicators;

export type IndicatorContext = {
  actor: Actor & { blocked?: boolean };
  now: Date;
  locale: string;
  timeZone: string;
  months: string[];
  modules: Record<ModuleKey, boolean>;
  /** El conserje de turno encendido: sin él, no hay acciones "sin identificar" que contar. */
  conciergeShift: boolean;
  spotCount: number;
  dueHours: Record<string, number>;
  categories: { id: string; label: string }[];
  unitLabels: Map<string, string>;
};

export type ChartView = { id: string; title: string; description?: string; points: ChartPoint[]; summary: string };
/** `id`: estable dentro del área, para los favoritos (el texto puede cambiar). */
export type StatView = { id: string; label: string; value: string; detail?: string };
export type BreakdownView = {
  id: string;
  title: string;
  description?: string;
  items: BreakdownItem[];
  /** Un reparto de pocas partes que suman un total va en un anillo; el resto, en barras. */
  donut?: { totalDisplay: string; totalLabel: string };
};
export type RankingView = {
  id: string;
  title: string;
  valueLabel: string;
  rows: { unitId: string; label: string; display: string }[];
  note?: string;
};
/** Las áreas de la página, en orden. */
export type SectionId =
  "tu-vivienda" | "estacionamientos" | "solicitudes" | "visitas" | "libro-avisos" | "comunidad" | "caseta";

export type SectionView = {
  id: SectionId;
  title: string;
  description: string;
  stats: StatView[];
  charts: ChartView[];
  breakdowns: BreakdownView[];
  rankings: RankingView[];
};

const weekdayLabels = ["", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

function formatters(locale: string) {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const pesos = new Intl.NumberFormat(locale, { style: "currency", currency: "CLP", maximumFractionDigits: 0 });
  return {
    count: (value: number) => number.format(value),
    percent: (value: number) => `${number.format(value)} %`,
    pesos: (value: number) => pesos.format(value),
    hours: (value: number) => `${decimal.format(value)} h`,
    days: (value: number) => `${decimal.format(value)} ${value === 1 ? "día" : "días"}`,
  };
}

/** Frase del gráfico: el mes en curso y la comparación con el anterior. */
function chartSummary(values: (number | null)[], format: (value: number) => string, months: string[], locale: string) {
  const current = values[values.length - 1];
  const previous = values[values.length - 2];
  const previousName = monthLabel(months[months.length - 2], locale, "long").split(" ")[0];
  if (current === null || current === undefined) return "Sin datos este mes.";
  const base = `Este mes: ${format(current)}`;
  if (previous === null || previous === undefined) return `${base}.`;
  return `${base} (${previousName}: ${format(previous)}).`;
}

/**
 * * El globo de cada barra: contra el mes anterior, en % o, si el valor ya es un porcentaje, en puntos (de 40 % a
 * * 44 % son 4 puntos, no un 10 %). El mes en curso no se compara: aún no termina.
 */
function pointChange(
  values: (number | null)[],
  index: number,
  months: string[],
  locale: string,
  percentValues: boolean,
): string | undefined {
  if (index === values.length - 1) return "Mes en curso";
  const current = values[index];
  const previous = index > 0 ? values[index - 1] : null;
  if (current === null || previous === null || previous === undefined) return undefined;
  const name = monthLabel(months[index - 1], locale, "long").split(" ")[0];
  if (current === previous) return `Igual que ${name}`;
  const sign = current > previous ? "+" : "−";
  if (percentValues) {
    const diff = Math.abs(current - previous);
    return `${sign}${Math.round(diff)} ${Math.round(diff) === 1 ? "punto" : "puntos"} vs ${name}`;
  }
  const change = percentChange(current, previous);
  return change === null ? `${name}: 0` : `${sign}${Math.abs(change)} % vs ${name}`;
}

function chart(
  id: string,
  title: string,
  values: (number | null)[],
  format: (value: number) => string,
  ctx: IndicatorContext,
  description?: string,
  percentValues = false,
): ChartView {
  return {
    id,
    title,
    description,
    summary: chartSummary(values, format, ctx.months, ctx.locale),
    points: ctx.months.map((month, index) => ({
      month,
      label: monthLabel(month, ctx.locale),
      longLabel: monthLabel(month, ctx.locale, "long"),
      value: values[index],
      display: values[index] === null ? "Sin datos" : format(values[index] as number),
      change: pointChange(values, index, ctx.months, ctx.locale, percentValues),
    })),
  };
}

/** El último mes cerrado contra el anterior, para el detalle de un número destacado. */
function comparedText(current: number, previous: number, months: string[], locale: string): string | undefined {
  const change = percentChange(current, previous);
  if (change === null) return undefined;
  const name = monthLabel(months[months.length - 3], locale, "long").split(" ")[0];
  if (change === 0) return `Igual que ${name}`;
  return `${Math.abs(change)} % ${change > 0 ? "más" : "menos"} que ${name}`;
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/** Partes que caben en un anillo: con más, las menores se juntan en "Otras". */
const DONUT_PARTS = 5;

/**
 * * Reparto en anillo: de la mayor a la menor y, si son más de 5, las 4 mayores y "Otras" con el resto (un anillo
 * * con muchos trozos no se lee).
 */
function donut(
  view: Omit<BreakdownView, "donut">,
  totalLabel: string,
  format: (value: number) => string,
): BreakdownView {
  const sorted = view.items.filter((item) => item.value > 0).sort((a, b) => b.value - a.value);
  const items =
    sorted.length > DONUT_PARTS
      ? [
          ...sorted.slice(0, DONUT_PARTS - 1),
          (() => {
            const value = sum(sorted.slice(DONUT_PARTS - 1).map((item) => item.value));
            return { key: OTHER_KEY, label: "Otras", value, display: format(value) };
          })(),
        ]
      : sorted;
  return { ...view, items, donut: { totalDisplay: format(sum(items.map((item) => item.value))), totalLabel } };
}

function ranking(
  data: IndicatorData,
  ctx: IndicatorContext,
  id: string,
  title: string,
  valueLabel: string,
  metric: IndicatorUnitMetric,
  area: IndicatorDetailArea,
): RankingView {
  const from = data.detailFrom[area];
  const months = from ? ctx.months.filter((month) => month >= from) : ctx.months;
  const count = formatters(ctx.locale).count;
  return {
    id,
    title,
    valueLabel,
    rows: topUnits(data.units, metric, months).map((row) => ({
      unitId: row.unitId,
      label: ctx.unitLabels.get(row.unitId) ?? "Vivienda",
      display: count(row.value),
    })),
    note:
      from && from > ctx.months[0]
        ? `Detalle por vivienda desde ${monthLabel(from, ctx.locale, "long")}: lo anterior se borró según los plazos de conservación.`
        : undefined,
  };
}

/** Lo de "Tu vivienda", en orden, con el módulo que lo muestra. */
const mineStats: { metric: IndicatorMineMetric; module: ModuleKey; label: string }[] = [
  { metric: "unit.visits", module: "visitors", label: "Visitas de tu vivienda" },
  { metric: "unit.reservations", module: "parking", label: "Reservas de estacionamientos" },
  { metric: "unit.parking_minutes", module: "parking", label: "Horas reservadas" },
  { metric: "own.parcels", module: "parcels", label: "Tus encomiendas" },
  { metric: "own.requests", module: "maintenance", label: "Tus solicitudes" },
];

/**
 * * "Tu vivienda": lo de quien mira este mes, con el anterior debajo. Las visitas y las reservas son de toda la
 * * vivienda; las encomiendas y las solicitudes, solo suyas. Sin nada en los dos meses, no se muestra.
 */
function mySection(data: IndicatorData, ctx: IndicatorContext): SectionView | null {
  const f = formatters(ctx.locale);
  const [previousMonth, currentMonth] = ctx.months.slice(-2);
  const previousName = monthLabel(previousMonth, ctx.locale, "long").split(" ")[0];
  const value = (metric: IndicatorMineMetric, month: string) =>
    data.mine
      .filter((row) => row.metric === metric && row.month === month)
      .reduce((total, row) => total + row.value, 0);
  const shown = mineStats.filter((stat) => ctx.modules[stat.module]);
  if (!shown.some((stat) => value(stat.metric, currentMonth) > 0 || value(stat.metric, previousMonth) > 0)) return null;
  const format = (metric: IndicatorMineMetric, amount: number) =>
    metric === "unit.parking_minutes" ? f.hours(amount / 60) : f.count(amount);
  return {
    id: "tu-vivienda",
    title: "Tu vivienda",
    description:
      "Este mes. Solo tú ves esto: visitas y reservas son de toda la vivienda; encomiendas y solicitudes, tuyas.",
    stats: shown.map((stat) => ({
      id: stat.metric,
      label: stat.label,
      value: format(stat.metric, value(stat.metric, currentMonth)),
      detail: `${previousName.charAt(0).toUpperCase()}${previousName.slice(1)}: ${format(stat.metric, value(stat.metric, previousMonth))}`,
    })),
    charts: [],
    breakdowns: [],
    rankings: [],
  };
}

/**
 * * Horas de turno de cada conserje en un mes, de más a menos, con sus turnos al lado: solo el tiempo en que se
 * * identificó (lo trabajado sin identificarse no es de nadie). Solo la administración.
 */
function conciergeHours(data: IndicatorData, ctx: IndicatorContext, month: string, id: string): BreakdownView {
  const f = formatters(ctx.locale);
  const current = month === ctx.months[ctx.months.length - 1];
  const name = monthLabel(month, ctx.locale, "long").split(" ")[0];
  return {
    id,
    title: current ? "Horas por conserje este mes" : `Horas por conserje en ${name}`,
    description: current ? "Lo que va del mes, con sus turnos." : "Con sus turnos, solo el tiempo identificado.",
    items: data.concierges
      .filter((row) => row.month === month)
      .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name, ctx.locale))
      .map((row) => ({
        key: row.conciergeId,
        label: shortName(row.name),
        value: row.minutes,
        display: `${f.hours(row.minutes / 60)} · ${f.count(row.shifts)} ${row.shifts === 1 ? "turno" : "turnos"}`,
      })),
  };
}

/**
 * * Un área con algún movimiento en los 12 meses: un gráfico, un reparto o una vivienda distintos de cero. Los números
 * * destacados salen de esos mismos datos, así que no cuentan (ej: "Viviendas que nunca han ingresado" no es movimiento).
 */
function hasActivity(section: SectionView): boolean {
  return (
    section.charts.some((chart) => chart.points.some((point) => (point.value ?? 0) > 0)) ||
    section.breakdowns.some((breakdown) => breakdown.items.some((item) => item.value > 0)) ||
    section.rankings.some((item) => item.rows.length > 0)
  );
}

/**
 * * Las secciones de la página, solo con lo que el perfil ve, los módulos encendidos y algún movimiento: un área todo
 * * en cero (ej: un módulo recién encendido) no se muestra, tampoco en el resumen para la asamblea, y aparece sola
 * * cuando tenga datos. La caseta se muestra siempre a quien la ve.
 */
export function indicatorSections(data: IndicatorData, ctx: IndicatorContext): SectionView[] {
  const f = formatters(ctx.locale);
  const rows = data.rows;
  const months = ctx.months;
  const values = (metric: IndicatorMetric, dimension?: string) => monthlyValues(rows, metric, months, dimension);
  const sees = (metric: IndicatorMetric) => canViewIndicator(ctx.actor, metric);
  const detail = can(ctx.actor, "indicators:detail");
  const closed = months.slice(0, -1);
  const last = months.length - 2;
  const sections: SectionView[] = [];

  const mine = mySection(data, ctx);
  if (mine) sections.push(mine);

  if (ctx.modules.parking && sees("parking.reservations")) {
    const reservations = values("parking.reservations");
    const minutes = values("parking.minutes");
    const occupancyValues = months.map((month, index) =>
      occupancy(minutes[index], month, ctx.spotCount, ctx.now, ctx.timeZone),
    );
    const byWeekday = totalsByDimension(rows, "parking.by_weekday", closed);
    const byHour = totalsByDimension(rows, "parking.by_hour", closed);
    sections.push({
      id: "estacionamientos",
      title: "Estacionamientos de visitas",
      description: "Reservas de las viviendas, visitas y servicios, sin las canceladas.",
      stats: [
        {
          id: "reservas-mes",
          label: "Reservas del mes pasado",
          value: f.count(reservations[last]),
          detail: comparedText(reservations[last], reservations[last - 1], months, ctx.locale),
        },
        {
          id: "horas-mes",
          label: "Horas reservadas del mes pasado",
          value: f.count(Math.round(minutes[last] / 60)),
        },
        ...(sees("parking.staff_cancelled")
          ? [
              {
                id: "canceladas-caseta",
                label: "Canceladas por la caseta (12 meses)",
                value: f.count(sum(values("parking.staff_cancelled"))),
              },
            ]
          : []),
      ],
      charts: [
        chart("reservas", "Reservas por mes", reservations, f.count, ctx),
        chart(
          "ocupacion",
          "Ocupación",
          occupancyValues,
          f.percent,
          ctx,
          "Horas reservadas sobre las horas de todos los estacionamientos de visitas.",
          true,
        ),
      ],
      breakdowns: [
        {
          id: "dias",
          title: "Días con más reservas",
          description: "En los últimos 12 meses cerrados.",
          items: byWeekday
            .sort((a, b) => Number(a.dimension) - Number(b.dimension))
            .map((item) => ({
              key: item.dimension,
              label: weekdayLabels[Number(item.dimension)] ?? item.dimension,
              value: item.value,
              display: f.count(item.value),
            })),
        },
        {
          id: "horas",
          title: "Hora de inicio de las reservas",
          description: "Las 6 horas con más reservas.",
          items: byHour.slice(0, 6).map((item) => ({
            key: item.dimension,
            label: `${item.dimension.padStart(2, "0")}:00`,
            value: item.value,
            display: f.count(item.value),
          })),
        },
      ],
      rankings: detail
        ? [
            ranking(
              data,
              ctx,
              "viviendas-reservas",
              "Viviendas que más reservan",
              "Reservas",
              "parking.reservations",
              "parking",
            ),
          ]
        : [],
    });
  }

  if (ctx.modules.maintenance && sees("maintenance.reported")) {
    const reported = values("maintenance.reported");
    const resolved = values("maintenance.resolved");
    const due = months.map((month) => resolvedWithinDue(rows, month, ctx.dueHours));
    const categoryLabel = new Map(ctx.categories.map((category) => [category.id, category.label]));
    const lastDue = due[last];
    sections.push({
      id: "solicitudes",
      title: "Solicitudes de mantención",
      description: "Lo que vecinos y personal reportan, y cuánto tarda en resolverse.",
      stats: [
        {
          id: "dentro-del-plazo",
          label: "Resueltas dentro del plazo (mes pasado)",
          value: lastDue.percent === null ? "Sin resueltas" : f.percent(lastDue.percent),
          detail: lastDue.total ? `${lastDue.onTime} de ${lastDue.total}` : undefined,
        },
        {
          id: "dias-resolver",
          label: "Días hasta resolver (mes pasado)",
          value: lastDue.averageDays === null ? "Sin resueltas" : f.days(lastDue.averageDays),
          detail: "En promedio",
        },
      ],
      charts: [
        chart("reportadas", "Reportadas por mes", reported, f.count, ctx),
        chart("resueltas", "Resueltas por mes", resolved, f.count, ctx),
        ...(sees("maintenance.cost")
          ? [chart("costo", "Costo por mes", values("maintenance.cost"), f.pesos, ctx, "De las resueltas en el mes.")]
          : []),
      ],
      breakdowns: [
        donut(
          {
            id: "categorias",
            title: "Por categoría",
            description: "Reportadas en los últimos 12 meses.",
            items: totalsByDimension(rows, "maintenance.reported", months).map((item) => ({
              key: item.dimension,
              label: categoryLabel.get(item.dimension) ?? "Otra",
              value: item.value,
              display: f.count(item.value),
            })),
          },
          "solicitudes",
          f.count,
        ),
      ],
      rankings: [],
    });
  }

  if ((ctx.modules.visitors || ctx.modules.parcels) && sees("visitors.entries")) {
    const entries = values("visitors.entries");
    const received = values("parcels.received");
    const delivered = values("parcels.delivered");
    const deliveryHours = values("parcels.delivery_hours");
    const peak = totalsByDimension(rows, "visitors.by_hour", closed).slice(0, 6);
    const lastPickup = delivered[last] ? deliveryHours[last] / delivered[last] / 24 : null;
    sections.push({
      id: "visitas",
      title: "Visitas y encomiendas",
      description: "El trabajo de la caseta: quién entra y lo que llega.",
      stats: [
        ...(ctx.modules.visitors
          ? [
              {
                id: "visitas-mes-pasado",
                label: "Visitas del mes pasado",
                value: f.count(entries[last]),
                detail: comparedText(entries[last], entries[last - 1], months, ctx.locale),
              },
            ]
          : []),
        ...(ctx.modules.parcels
          ? [
              {
                id: "dias-retirar",
                label: "Días hasta retirar una encomienda (mes pasado)",
                value: lastPickup === null ? "Sin entregas" : f.days(lastPickup),
                detail: "En promedio",
              },
            ]
          : []),
        ...(ctx.modules.visitors && sees("visitors.overstays")
          ? [
              {
                id: "visitas-pasadas-plazo",
                label: "Visitas que se pasaron del plazo (12 meses)",
                value: f.count(sum(values("visitors.overstays"))),
              },
            ]
          : []),
      ],
      charts: [
        ...(ctx.modules.visitors ? [chart("visitas-mes", "Visitas por mes", entries, f.count, ctx)] : []),
        ...(ctx.modules.parcels ? [chart("encomiendas-mes", "Encomiendas por mes", received, f.count, ctx)] : []),
      ],
      breakdowns: ctx.modules.visitors
        ? [
            donut(
              {
                id: "tipos",
                title: "Por tipo",
                description: "Ingresos de los últimos 12 meses.",
                items: totalsByDimension(rows, "visitors.entries", months).map((item) => ({
                  key: item.dimension,
                  label: visitorKindLabels[item.dimension as VisitorKind] ?? item.dimension,
                  value: item.value,
                  display: f.count(item.value),
                })),
              },
              "ingresos",
              f.count,
            ),
            {
              id: "horas-punta",
              title: "Horas punta de la caseta",
              description: "Las 6 horas con más ingresos.",
              items: peak.map((item) => ({
                key: item.dimension,
                label: `${item.dimension.padStart(2, "0")}:00`,
                value: item.value,
                display: f.count(item.value),
              })),
            },
          ]
        : [],
      rankings: detail
        ? [
            ...(ctx.modules.visitors
              ? [
                  ranking(
                    data,
                    ctx,
                    "viviendas-visitas",
                    "Viviendas con más visitas",
                    "Visitas",
                    "visitors.entries",
                    "visitors",
                  ),
                ]
              : []),
            ...(ctx.modules.parcels
              ? [
                  ranking(
                    data,
                    ctx,
                    "viviendas-encomiendas",
                    "Viviendas con más encomiendas",
                    "Encomiendas",
                    "parcels.received",
                    "parcels",
                  ),
                ]
              : []),
          ]
        : [],
    });
  }

  if ((ctx.modules.logbook || ctx.modules.announcements) && sees("logbook.novelties")) {
    const complaints = sees("logbook.complaints");
    const answered = values("logbook.complaints_answered");
    const responseHours = values("logbook.response_hours");
    const readPercent = months.map((_, index) =>
      ratio(values("announcements.read_units")[index], values("announcements.target_units")[index]),
    );
    sections.push({
      id: "libro-avisos",
      title: "Libro de novedades y avisos",
      description: "Lo que anota la caseta y lo que se informa a la comunidad.",
      stats: [
        ...(ctx.modules.logbook && complaints
          ? [
              {
                id: "horas-responder",
                label: "Horas hasta responder un reclamo (mes pasado)",
                value: answered[last] ? f.hours(responseHours[last] / answered[last]) : "Sin respuestas",
                detail: "En promedio",
              },
            ]
          : []),
        ...(ctx.modules.announcements
          ? [
              {
                id: "lectura-avisos",
                label: "Viviendas que leen los avisos (mes pasado)",
                value: readPercent[last] === null ? "Sin avisos" : f.percent(readPercent[last] as number),
              },
            ]
          : []),
      ],
      charts: [
        ...(ctx.modules.logbook
          ? [chart("novedades", "Novedades por mes", values("logbook.novelties"), f.count, ctx)]
          : []),
        ...(ctx.modules.logbook && complaints
          ? [chart("reclamos", "Reclamos por mes", values("logbook.complaints"), f.count, ctx)]
          : []),
        ...(ctx.modules.announcements
          ? [chart("avisos", "Avisos publicados", values("announcements.published"), f.count, ctx)]
          : []),
      ],
      breakdowns: ctx.modules.announcements
        ? [
            donut(
              {
                id: "tipos-avisos",
                title: "Avisos por tipo",
                description: "En los últimos 12 meses.",
                items: totalsByDimension(rows, "announcements.published", months).map((item) => ({
                  key: item.dimension,
                  label: announcementKindLabels[item.dimension as AnnouncementKind] ?? item.dimension,
                  value: item.value,
                  display: f.count(item.value),
                })),
              },
              "avisos",
              f.count,
            ),
          ]
        : [],
      rankings: [],
    });
  }

  if (canViewSnapshot(ctx.actor)) {
    const snapshot = (metric: string, dimension = "") =>
      data.snapshot.find((row) => row.metric === metric && row.dimension === dimension)?.value ?? 0;
    const active = values("app.active_units");
    const units = snapshot("app.units");
    const wall = ctx.modules.wall;
    const pets = data.snapshot
      .filter((row) => row.metric === "pets.by_species")
      .sort((a, b) => b.value - a.value)
      .map((row) => ({
        key: row.dimension,
        label: petSpeciesLabels[row.dimension as PetSpecies] ?? row.dimension,
        value: row.value,
        display: f.count(row.value),
      }));
    sections.push({
      id: "comunidad",
      title: "Uso de la app y comunidad",
      description: "Cuántas viviendas usan la app y cómo participa la comunidad.",
      stats: [
        {
          id: "viviendas-activas-mes",
          label: "Viviendas que ingresaron el mes pasado",
          value: f.count(active[last]),
          detail: units ? `De ${f.count(units)} viviendas` : undefined,
        },
        {
          id: "nunca-ingresaron",
          label: "Viviendas que nunca han ingresado",
          value: f.count(snapshot("app.never_units")),
          detail: "Hoy",
        },
      ],
      charts: [
        chart("viviendas-activas", "Viviendas que ingresaron", active, f.count, ctx),
        ...(wall ? [chart("muro", "Publicaciones del muro", values("wall.posts"), f.count, ctx)] : []),
        ...(wall
          ? [
              chart(
                "participacion",
                "Me gusta y comentarios",
                values("wall.likes").map((likes, index) => likes + values("wall.comments")[index]),
                f.count,
                ctx,
              ),
            ]
          : []),
      ],
      breakdowns: ctx.modules.pets
        ? [
            donut(
              { id: "mascotas", title: "Censo de mascotas", description: "Registradas hoy.", items: pets },
              "mascotas",
              f.count,
            ),
          ]
        : [],
      rankings: [],
    });
  }

  if (ctx.conciergeShift && sees("concierge.unidentified")) {
    const actions = values("concierge.actions");
    const unidentified = values("concierge.unidentified");
    const percent = months.map((_, index) => ratio(unidentified[index], actions[index]));
    sections.push({
      id: "caseta",
      title: "Caseta",
      description: "Turnos de los conserjes y acciones sin identificar.",
      stats: [],
      charts: [
        chart("sin-identificar", "Sin identificar", percent, f.percent, ctx, "Del total de acciones del mes.", true),
      ],
      breakdowns: detail
        ? [
            conciergeHours(data, ctx, months[months.length - 2], "horas-conserje-anterior"),
            conciergeHours(data, ctx, months[months.length - 1], "horas-conserje-actual"),
          ]
        : [],
      rankings: [],
    });
  }

  // * La caseta siempre: un 0 % sin identificar es una buena noticia, no falta de datos.
  return sections.filter((section) => section.id === "caseta" || section.id === "tu-vivienda" || hasActivity(section));
}

/** Una tarjeta de favorito en el inicio: el área, el indicador y su número de ahora, con enlace a su gráfico. */
export type FavoriteView = {
  key: string;
  /** Id del elemento en /indicadores, para llegar a él desde el inicio. */
  anchor: string;
  href: string;
  area: string;
  title: string;
  value: string;
  detail?: string;
  /** Las barras de los 12 meses, si es un gráfico por mes. */
  bars?: (number | null)[];
};

/** Id del elemento de un indicador en la página (el enlace del inicio lleva ahí). */
export function itemAnchor(sectionId: SectionId, itemId: string): string {
  return `${sectionId}--${itemId}`.replaceAll(".", "-");
}

/**
 * * Todo lo que la persona puede marcar como favorito, con lo que muestra su tarjeta: los gráficos por mes (el mes
 * * en curso y el anterior), los repartos (el total o el mayor) y los números destacados. Solo lo que ve ahora.
 */
export function favoriteCatalog(sections: SectionView[]): Map<string, FavoriteView> {
  const catalog = new Map<string, FavoriteView>();
  const add = (section: SectionView, id: string, view: Omit<FavoriteView, "key" | "anchor" | "href" | "area">) => {
    const anchor = itemAnchor(section.id, id);
    const key = favoriteKey(section.id, id);
    catalog.set(key, { key, anchor, href: `${INDICATORS_HREF}#${anchor}`, area: section.title, ...view });
  };
  for (const section of sections) {
    for (const stat of section.stats)
      add(section, stat.id, { title: stat.label, value: stat.value, detail: stat.detail });
    for (const item of section.charts) {
      const [previous, current] = item.points.slice(-2);
      add(section, item.id, {
        title: item.title,
        value: current?.display ?? "Sin datos",
        detail: previous ? `${previous.longLabel.split(" ")[0]}: ${previous.display}` : undefined,
        bars: item.points.map((point) => point.value),
      });
    }
    for (const item of section.breakdowns) {
      const [top] = item.items;
      add(section, item.id, {
        title: item.title,
        value: item.donut ? item.donut.totalDisplay : (top?.label ?? "Sin datos"),
        detail: top ? (item.donut ? `${item.donut.totalLabel} · más: ${top.label}` : top.display) : undefined,
      });
    }
  }
  return catalog;
}

/** Los favoritos de la persona que aún ve, en el orden en que los marcó. */
export function favoriteViews(sections: SectionView[], keys: string[]): FavoriteView[] {
  const catalog = favoriteCatalog(sections);
  return keys.flatMap((key) => catalog.get(key) ?? []);
}

/** Nombre de cada indicador en "Lo que cambió" (en plural, para "subieron" o "bajaron"). */
const highlightNames: Partial<Record<IndicatorMetric, string>> = {
  "parking.reservations": "las reservas de estacionamientos",
  "maintenance.reported": "las solicitudes reportadas",
  "visitors.entries": "las visitas",
  "parcels.received": "las encomiendas",
  "logbook.complaints": "los reclamos",
  "app.active_units": "las viviendas que ingresaron a la app",
  "wall.posts": "las publicaciones del muro",
};

const highlightModules: Partial<Record<IndicatorMetric, ModuleKey>> = {
  "parking.reservations": "parking",
  "maintenance.reported": "maintenance",
  "visitors.entries": "visitors",
  "parcels.received": "parcels",
  "logbook.complaints": "logbook",
  "wall.posts": "wall",
};

/** "Lo que cambió este mes", solo con lo que el perfil ve. */
export function indicatorHighlights(data: IndicatorData, ctx: IndicatorContext): string[] {
  const names = Object.fromEntries(
    (Object.entries(highlightNames) as [IndicatorMetric, string][]).filter(([metric]) => {
      const moduleKey = highlightModules[metric];
      if (moduleKey && !ctx.modules[moduleKey]) return false;
      return metric === "app.active_units" ? canViewSnapshot(ctx.actor) : canViewIndicator(ctx.actor, metric);
    }),
  );
  return highlights(data.rows, ctx.months, ctx.locale, names).map((item) => item.text);
}

/** El área de cada indicador, para el CSV: sale solo si su área se muestra. */
const metricSections: Record<IndicatorMetric, SectionId> = {
  "parking.reservations": "estacionamientos",
  "parking.minutes": "estacionamientos",
  "parking.by_weekday": "estacionamientos",
  "parking.by_hour": "estacionamientos",
  "parking.staff_cancelled": "estacionamientos",
  "visitors.entries": "visitas",
  "visitors.by_hour": "visitas",
  "visitors.unidentified": "visitas",
  "visitors.overstays": "visitas",
  "parcels.received": "visitas",
  "parcels.delivered": "visitas",
  "parcels.delivery_hours": "visitas",
  "logbook.novelties": "libro-avisos",
  "logbook.complaints": "libro-avisos",
  "logbook.complaints_answered": "libro-avisos",
  "logbook.response_hours": "libro-avisos",
  "announcements.published": "libro-avisos",
  "announcements.target_units": "libro-avisos",
  "announcements.read_units": "libro-avisos",
  "concierge.actions": "caseta",
  "concierge.unidentified": "caseta",
  "maintenance.reported": "solicitudes",
  "maintenance.reported_scope": "solicitudes",
  "maintenance.resolved": "solicitudes",
  "maintenance.resolved_hours": "solicitudes",
  "maintenance.cost": "solicitudes",
  "wall.posts": "comunidad",
  "wall.likes": "comunidad",
  "wall.comments": "comunidad",
  "app.active_units": "comunidad",
};

/** El módulo de cada grupo de indicadores: dentro de un área, uno apagado no sale (ej: encomiendas en Visitas). */
const metricModules: Partial<Record<string, ModuleKey>> = {
  parking: "parking",
  visitors: "visitors",
  parcels: "parcels",
  logbook: "logbook",
  announcements: "announcements",
  maintenance: "maintenance",
  wall: "wall",
};

/**
 * * Las opciones fijas de un indicador, que salen aunque estén en cero (ej: una categoría sin solicitudes). Las horas
 * * no: 24 filas vacías por indicador no dicen nada; salen las que tienen registros.
 */
function fixedDimensions(metric: IndicatorMetric, ctx: IndicatorContext): string[] {
  switch (metric) {
    case "parking.by_weekday":
      return ["1", "2", "3", "4", "5", "6", "7"];
    case "visitors.entries":
      return visitorKinds;
    case "announcements.published":
      return announcementKinds;
    case "maintenance.reported":
      return ctx.categories.map((category) => category.id);
    case "maintenance.reported_scope":
      return ["common", "unit"];
    case "parking.by_hour":
    case "visitors.by_hour":
    case "maintenance.resolved_hours":
      return [];
    default:
      return [""];
  }
}

/**
 * * Las filas del CSV: los indicadores de las áreas que se muestran, todos, también los que están en cero (un cero en
 * * un área con movimiento es un dato: "0 reclamos en marzo"). Un área sin movimiento no sale, como en la página.
 */
export function csvKeys(data: IndicatorData, ctx: IndicatorContext): IndicatorCsvKey[] {
  const visible = new Set(indicatorSections(data, ctx).map((section) => section.id));
  return (Object.keys(metricSections) as IndicatorMetric[])
    .filter((metric) => {
      const moduleKey = metricModules[metric.split(".")[0]];
      return (
        visible.has(metricSections[metric]) &&
        canViewIndicator(ctx.actor, metric) &&
        (!moduleKey || ctx.modules[moduleKey])
      );
    })
    .flatMap((metric) => {
      const present = data.rows
        .filter((row) => row.metric === metric && ctx.months.includes(row.month))
        .map((row) => row.dimension);
      return [...new Set([...fixedDimensions(metric, ctx), ...present])].map((dimension) => ({ metric, dimension }));
    });
}

/** Nombre de cada fila del CSV. */
export function csvLabel(
  metric: IndicatorMetric,
  dimension: string,
  ctx: Pick<IndicatorContext, "categories">,
): string {
  const names: Record<IndicatorMetric, string> = {
    "parking.reservations": "Estacionamientos: reservas",
    "parking.minutes": "Estacionamientos: minutos reservados",
    "parking.by_weekday": "Estacionamientos: reservas por día",
    "parking.by_hour": "Estacionamientos: reservas por hora de inicio",
    "parking.staff_cancelled": "Estacionamientos: canceladas por la caseta",
    "visitors.entries": "Visitas: ingresos",
    "visitors.by_hour": "Visitas: ingresos por hora",
    "visitors.unidentified": "Visitas: sin identificar",
    "visitors.overstays": "Visitas: se pasaron del plazo",
    "parcels.received": "Encomiendas: recibidas",
    "parcels.delivered": "Encomiendas: entregadas",
    "parcels.delivery_hours": "Encomiendas: horas hasta retirar (suma)",
    "logbook.novelties": "Libro: novedades",
    "logbook.complaints": "Libro: reclamos",
    "logbook.complaints_answered": "Libro: reclamos respondidos",
    "logbook.response_hours": "Libro: horas hasta responder (suma)",
    "announcements.published": "Avisos: publicados",
    "announcements.target_units": "Avisos: viviendas destinatarias",
    "announcements.read_units": "Avisos: viviendas que leyeron",
    "concierge.actions": "Caseta: acciones",
    "concierge.unidentified": "Caseta: acciones sin identificar",
    "maintenance.reported": "Solicitudes: reportadas",
    "maintenance.reported_scope": "Solicitudes: reportadas por lugar",
    "maintenance.resolved": "Solicitudes: resueltas",
    "maintenance.resolved_hours": "Solicitudes: resueltas por horas hasta resolver",
    "maintenance.cost": "Solicitudes: costo (pesos)",
    "wall.posts": "Muro: publicaciones",
    "wall.likes": "Muro: me gusta",
    "wall.comments": "Muro: comentarios",
    "app.active_units": "Uso de la app: viviendas que ingresaron",
  };
  if (!dimension) return names[metric];
  const detail =
    metric === "maintenance.reported"
      ? (ctx.categories.find((category) => category.id === dimension)?.label ?? dimension)
      : metric === "visitors.entries"
        ? (visitorKindLabels[dimension as VisitorKind] ?? dimension)
        : metric === "announcements.published"
          ? (announcementKindLabels[dimension as AnnouncementKind] ?? dimension)
          : metric === "maintenance.reported_scope"
            ? dimension === "common"
              ? "espacios comunes"
              : "vivienda"
            : metric === "parking.by_weekday"
              ? (weekdayLabels[Number(dimension)] ?? dimension)
              : metric.endsWith("by_hour")
                ? `${dimension.padStart(2, "0")}:00`
                : dimension;
  return `${names[metric]} (${detail})`;
}
