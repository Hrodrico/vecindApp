import { announcementKindLabels } from "@/lib/announcements";
import {
  canViewIndicator,
  canViewSnapshot,
  monthLabel,
  monthlyValues,
  occupancy,
  ratio,
  resolvedWithinDue,
  totalsByDimension,
  type IndicatorData,
  type IndicatorMetric,
  type IndicatorMineMetric,
} from "@/lib/indicators";
import { CONCIERGE_SHIFTS_HREF } from "@/lib/navigation";
import { petSpeciesLabels } from "@/lib/pets";
import { can } from "@/lib/roles";
import { visitorKindLabels } from "@/lib/visitors";
import { shortName } from "@/lib/wall";
import type { AnnouncementKind, PetSpecies, VisitorKind } from "@/types/content";
import type { ModuleKey } from "@/types/site";
import { chart, comparedText, donut, formatters, ranking, sum, weekdayLabels } from "./charts";
import type { BreakdownView, IndicatorContext, SectionView } from "./view-types";

/** Lo que cada área necesita para armarse: los datos, los formatos y lo que ve el perfil. */
function sectionReader(data: IndicatorData, ctx: IndicatorContext) {
  const { rows } = data;
  const { months } = ctx;
  return {
    data,
    ctx,
    rows,
    months,
    f: formatters(ctx.locale),
    values: (metric: IndicatorMetric, dimension?: string) => monthlyValues(rows, metric, months, dimension),
    sees: (metric: IndicatorMetric) => canViewIndicator(ctx.actor, metric),
    detail: can(ctx.actor, "indicators:detail"),
    /** Los meses cerrados: todos menos el que está en curso. */
    closed: months.slice(0, -1),
    /** Posición del último mes cerrado. */
    last: months.length - 2,
  };
}
type Reader = ReturnType<typeof sectionReader>;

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

/** Reservas y ocupación de los estacionamientos de visitas. */
function parkingSection(reader: Reader): SectionView | null {
  const { data, ctx, f, rows, months, values, sees, detail, closed, last } = reader;
  if (!(ctx.modules.parking && sees("parking.reservations"))) return null;
  const reservations = values("parking.reservations");
  const minutes = values("parking.minutes");
  const occupancyValues = months.map((month, index) =>
    occupancy(minutes[index], month, ctx.spotCount, ctx.now, ctx.timeZone),
  );
  const byWeekday = totalsByDimension(rows, "parking.by_weekday", closed);
  const byHour = totalsByDimension(rows, "parking.by_hour", closed);
  return {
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
  };
}

/** Solicitudes de mantención: cuántas, en cuánto se resuelven y su costo. */
function maintenanceSection(reader: Reader): SectionView | null {
  const { ctx, f, rows, months, values, sees, last } = reader;
  if (!(ctx.modules.maintenance && sees("maintenance.reported"))) return null;
  const reported = values("maintenance.reported");
  const resolved = values("maintenance.resolved");
  const due = months.map((month) => resolvedWithinDue(rows, month, ctx.dueHours));
  const categoryLabel = new Map(ctx.categories.map((category) => [category.id, category.label]));
  const lastDue = due[last];
  return {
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
  };
}

/** Visitas y encomiendas, juntas: el trabajo de la caseta. */
function visitorsSection(reader: Reader): SectionView | null {
  const { data, ctx, f, rows, months, values, sees, detail, closed, last } = reader;
  if (!((ctx.modules.visitors || ctx.modules.parcels) && sees("visitors.entries"))) return null;
  const entries = values("visitors.entries");
  const received = values("parcels.received");
  const delivered = values("parcels.delivered");
  const deliveryHours = values("parcels.delivery_hours");
  const peak = totalsByDimension(rows, "visitors.by_hour", closed).slice(0, 6);
  const lastPickup = delivered[last] ? deliveryHours[last] / delivered[last] / 24 : null;
  return {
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
  };
}

/** Libro de novedades y avisos. */
function logbookSection(reader: Reader): SectionView | null {
  const { ctx, f, rows, months, values, sees, last } = reader;
  if (!((ctx.modules.logbook || ctx.modules.announcements) && sees("logbook.novelties"))) return null;
  const complaints = sees("logbook.complaints");
  const answered = values("logbook.complaints_answered");
  const responseHours = values("logbook.response_hours");
  const readPercent = months.map((_, index) =>
    ratio(values("announcements.read_units")[index], values("announcements.target_units")[index]),
  );
  return {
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
  };
}

/** Uso de la app, muro y mascotas: lo que se ve en totales. */
function communitySection(reader: Reader): SectionView | null {
  const { data, ctx, f, values, last } = reader;
  if (!canViewSnapshot(ctx.actor)) return null;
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
  return {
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

/** Turnos de los conserjes y acciones sin identificar. */
function boothSection(reader: Reader): SectionView | null {
  const { data, ctx, f, months, values, sees, detail } = reader;
  if (!(ctx.conciergeShift && sees("concierge.unidentified"))) return null;
  const actions = values("concierge.actions");
  const unidentified = values("concierge.unidentified");
  const percent = months.map((_, index) => ratio(unidentified[index], actions[index]));
  return {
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
    ...(detail && { link: { href: CONCIERGE_SHIFTS_HREF, label: "Ver los turnos día por día" } }),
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
  const reader = sectionReader(data, ctx);
  const sections = [
    mySection(data, ctx),
    parkingSection(reader),
    maintenanceSection(reader),
    visitorsSection(reader),
    logbookSection(reader),
    communitySection(reader),
    boothSection(reader),
  ].filter((section) => section !== null);

  // * La caseta siempre: un 0 % sin identificar es una buena noticia, no falta de datos.
  return sections.filter((section) => section.id === "caseta" || section.id === "tu-vivienda" || hasActivity(section));
}
