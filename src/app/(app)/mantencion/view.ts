import { site } from "@/lib/site";
import { formatMoment } from "@/lib/datetime";
import {
  formatAmount,
  maintenanceFilters,
  nextStatuses,
  priorityLabels,
  scopeFilters,
  statusLabels,
  type MaintenanceFilter,
} from "@/lib/maintenance";
import { getUnits } from "@/lib/data";
import { can, isStaff } from "@/lib/roles";
import type { Session } from "@/lib/session";
import type { MaintenanceRequest, MaintenanceScope, Unit } from "@/types/content";
import type { MaintenanceViewer } from "@/lib/data";
import type { MaintenanceListItem } from "@/components/maintenance/MaintenanceList";
import type { MaintenanceHistoryItem } from "@/components/maintenance/MaintenanceHistory";
import type { Option } from "@/components/maintenance/types";

/** Convierte las solicitudes de mantención en lo que muestran los componentes. */

export const MAINTENANCE_HREF = "/mantencion";
export const MAINTENANCE_REPORT_HREF = "/mantencion/reportar";
export const maintenanceHref = (id: string) => `${MAINTENANCE_HREF}/${id}`;
/** Fotos: las sirve src/app/(app)/mantencion/fotos/[id] con la sesión de quien las pide. */
export const maintenancePhotoSrc = (id: string) => `${MAINTENANCE_HREF}/fotos/${id}`;

/** Quién mira: decide qué solicitudes ve (modo demo) y si ve proveedor y costo. */
export function maintenanceViewer({ resident, units }: Session): MaintenanceViewer {
  return { id: resident.id, unitIds: units.map((unit) => unit.id), manager: can(resident.role, "maintenance:manage") };
}

/** Viviendas por las que puede reportar: la suya; el personal y la gestión, cualquiera. */
export async function reportableUnitIds(session: Session): Promise<string[]> {
  const { resident, units } = session;
  if (isStaff(resident.role) || can(resident.role, "maintenance:manage")) return (await getUnits()).map((u) => u.id);
  return units.map((unit) => unit.id);
}

/** Enlace con los filtros: se omiten los valores por defecto para que la URL quede corta. */
export function maintenanceListHref(filter: MaintenanceFilter, scope?: MaintenanceScope, page = 1): string {
  const params = new URLSearchParams();
  if (filter !== "pending") params.set("estado", maintenanceFilters[filter].slug);
  if (scope) params.set("tipo", scopeFilters[scope].slug);
  if (page > 1) params.set("pagina", String(page));
  const query = params.toString();
  return query ? `${MAINTENANCE_HREF}?${query}` : MAINTENANCE_HREF;
}

const categoryLabel = (id: string) => site.maintenance.categories.find((c) => c.id === id)?.label ?? id;

function placeLabel(request: MaintenanceRequest, units: Unit[]): string {
  if (request.scope === "common") return "Espacio común";
  return units.find((unit) => unit.id === request.unitId)?.label ?? "Vivienda";
}

const moment = (iso: string, now: Date) => formatMoment(new Date(iso), now, site.locale, site.timeZone);

export function maintenanceListItems(requests: MaintenanceRequest[], units: Unit[], now: Date): MaintenanceListItem[] {
  return requests.map((request) => ({
    id: request.id,
    href: maintenanceHref(request.id),
    title: request.title,
    categoryLabel: categoryLabel(request.category),
    status: request.status,
    statusLabel: statusLabels[request.status],
    urgent: request.priority === "urgent",
    placeLabel: placeLabel(request, units),
    createdLabel: moment(request.createdAt, now),
    photoCount: request.photos.length,
  }));
}

/** Detalle: textos listos, historial y, para la gestión, quién la reportó y el costo. */
export function maintenanceDetail(request: MaintenanceRequest, units: Unit[], now: Date, viewer: MaintenanceViewer) {
  const history: MaintenanceHistoryItem[] = request.updates.map((update) => ({
    id: update.id,
    status: update.status,
    statusLabel: statusLabels[update.status],
    note: update.note,
    byLine: [update.authorName, moment(update.createdAt, now)].filter(Boolean).join(" · "),
  }));
  return {
    statusLabel: statusLabels[request.status],
    categoryLabel: categoryLabel(request.category),
    priorityLabel: priorityLabels[request.priority],
    placeLabel: placeLabel(request, units),
    createdLabel: moment(request.createdAt, now),
    // * El nombre de quien reportó lo ve la gestión; el vecino ve "Tú" si fue él.
    reporterLabel: viewer.manager ? request.reporterName : request.reporterId === viewer.id ? "Tú" : undefined,
    costLabel:
      request.cost && (request.cost.provider || request.cost.amount !== undefined)
        ? [request.cost.provider, request.cost.amount !== undefined ? formatAmount(request.cost.amount) : undefined]
            .filter(Boolean)
            .join(" · ")
        : undefined,
    history,
    photos: request.photos.map((photo, index) => ({
      id: photo.id,
      src: maintenancePhotoSrc(photo.id),
      alt: `Foto ${index + 1} de ${request.photos.length}: ${request.title}`,
      unoptimized: true as const,
    })),
  };
}

export const statusOptions = (request: MaintenanceRequest): Option[] =>
  nextStatuses[request.status].map((status) => ({ value: status, label: statusLabels[status] }));

export const categoryOptions: Option[] = site.maintenance.categories.map((c) => ({ value: c.id, label: c.label }));
