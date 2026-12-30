import { announcementKindLabels, announcementKinds } from "@/lib/announcements";
import { canViewIndicator, type IndicatorCsvKey, type IndicatorData, type IndicatorMetric } from "@/lib/indicators";
import { visitorKindLabels, visitorKinds } from "@/lib/visitors";
import type { AnnouncementKind, VisitorKind } from "@/types/content";
import type { ModuleKey } from "@/types/site";
import { weekdayLabels } from "./charts";
import { indicatorSections } from "./sections";
import type { IndicatorContext, SectionId } from "./view-types";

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
