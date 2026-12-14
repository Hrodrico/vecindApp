import { site } from "@/lib/site";
import { formatMoment } from "@/lib/datetime";
import {
  canCommentMaintenance,
  confirmationState,
  formatAmount,
  isOverdue,
  isPending,
  maintenanceDueAt,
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
import { shortName } from "@/lib/wall";
import type { MaintenancePhoto, MaintenanceRequest, MaintenanceScope, Unit } from "@/types/content";
import type { MaintenanceViewer } from "@/lib/data";
import type { MaintenanceListItem } from "@/components/maintenance/MaintenanceList";
import type { MaintenanceHistoryItem } from "@/components/maintenance/MaintenanceHistory";
import type { Option } from "@/components/maintenance/types";

/** Convierte las solicitudes de mantención en lo que muestran los componentes. */

/** * Mantención es una de las Solicitudes (el módulo `maintenance`, que en el menú se llama "Solicitudes"). */
export const MAINTENANCE_TITLE = "Mantención";
export const MAINTENANCE_HREF = "/solicitudes/mantencion";
export const MAINTENANCE_REPORT_HREF = "/solicitudes/mantencion/reportar";
export const maintenanceHref = (id: string) => `${MAINTENANCE_HREF}/${id}`;
/** Fotos: las sirve src/app/(app)/mantencion/fotos/[id] con la sesión de quien las pide. */
export const maintenancePhotoSrc = (id: string) => `${MAINTENANCE_HREF}/fotos/${id}`;
export const maintenanceThumbSrc = (id: string) => `${maintenancePhotoSrc(id)}/miniatura`;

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

export function placeLabel(request: Pick<MaintenanceRequest, "scope" | "unitId">, units: Unit[]): string {
  if (request.scope === "common") return "Espacio común";
  return units.find((unit) => unit.id === request.unitId)?.label ?? "Vivienda";
}

const moment = (iso: string, now: Date) => formatMoment(new Date(iso), now, site.locale, site.timeZone);

/** Plazo de una pendiente según su prioridad: "Plazo: Mañana, 09:00" o "Vencida desde lun 1 dic, 09:00". */
function dueInfo(request: MaintenanceRequest, now: Date): { overdue: boolean; dueLabel?: string } {
  if (!isPending(request.status)) return { overdue: false };
  const { dueHours } = site.maintenance;
  const due = moment(maintenanceDueAt(request, dueHours).toISOString(), now);
  return isOverdue(request, now, dueHours)
    ? { overdue: true, dueLabel: `Vencida desde ${due}` }
    : { overdue: false, dueLabel: `Plazo: ${due}` };
}

const supportLabel = (count: number) =>
  count === 1 ? "A 1 vecino más le pasa" : count > 1 ? `A ${count} vecinos más les pasa` : undefined;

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
    supportLabel: supportLabel(request.supportCount),
    ...dueInfo(request, now),
  }));
}

/** Detalle: textos listos, historial y, para la gestión, quién la reportó y el costo. */
export function maintenanceDetail(request: MaintenanceRequest, units: Unit[], now: Date, viewer: MaintenanceViewer) {
  const history: MaintenanceHistoryItem[] = request.updates.map((update) => ({
    id: update.id,
    status: update.status,
    statusLabel: statusLabels[update.status],
    note: update.note,
    // * Sin nombre: lo anotó quien reportó (al retirarla o decir que no quedó resuelta).
    byLine: [update.authorName ? shortName(update.authorName) : "Quien la reportó", moment(update.createdAt, now)].join(
      " · ",
    ),
  }));
  return {
    statusLabel: statusLabels[request.status],
    categoryLabel: categoryLabel(request.category),
    priorityLabel: priorityLabels[request.priority],
    placeLabel: placeLabel(request, units),
    createdLabel: moment(request.createdAt, now),
    // * El nombre de quien reportó lo ve la gestión; el vecino ve "Tú" si fue él.
    reporterLabel: viewer.manager ? reporterName(request) : request.reporterId === viewer.id ? "Tú" : undefined,
    costLabel:
      request.cost && (request.cost.provider || request.cost.amount !== undefined)
        ? [request.cost.provider, request.cost.amount !== undefined ? formatAmount(request.cost.amount) : undefined]
            .filter(Boolean)
            .join(" · ")
        : undefined,
    history,
    ...dueInfo(request, now),
    supportLabel: supportLabel(request.supportCount),
    // * Antes: las del problema; después: las del trabajo hecho, que sube la gestión.
    photos: gallery(request, "report", ""),
    resolutionPhotos: gallery(request, "resolution", "trabajo hecho en "),
    comments: request.comments.map((comment) => ({
      id: comment.id,
      body: comment.body,
      authorLabel: commentAuthorLabel(comment, request, viewer),
      dateLabel: moment(comment.createdAt, now),
    })),
    canComment: canCommentMaintenance(request, viewer),
    confirmation: confirmationInfo(request, now, viewer),
  };
}

const reporterName = (request: MaintenanceRequest) => request.reporterName && shortName(request.reporterName);

/**
 * * Quién escribió: la base guarda el nombre solo si es de la gestión. Lo demás es de quien reportó (su
 * * nombre solo lo ve la gestión) o de otra persona de esa vivienda. Al vecino, la gestión es "Gestión".
 */
function commentAuthorLabel(
  comment: MaintenanceRequest["comments"][number],
  request: MaintenanceRequest,
  viewer: MaintenanceViewer,
): string {
  if (comment.authorId === viewer.id) return "Tú";
  if (comment.authorName) return viewer.manager ? shortName(comment.authorName) : "Gestión";
  if (comment.authorId !== request.reporterId) return "Vecino de la vivienda";
  return (viewer.manager && reporterName(request)) || "Quien la reportó";
}

function gallery(request: MaintenanceRequest, kind: MaintenancePhoto["kind"], prefix: string) {
  const photos = request.photos.filter((photo) => photo.kind === kind);
  return photos.map((photo, index) => ({
    id: photo.id,
    src: maintenancePhotoSrc(photo.id),
    thumbSrc: maintenanceThumbSrc(photo.id),
    alt: `Foto ${index + 1} de ${photos.length}: ${prefix}${request.title}`,
    unoptimized: true as const,
  }));
}

/**
 * ¿Quedó resuelto? `ask`: quien reportó puede responder; `close`: la gestión puede cerrarla; `label`:
 * cómo quedó (confirmada por quien reportó, cerrada por la gestión o confirmada sola tras el plazo).
 */
function confirmationInfo(request: MaintenanceRequest, now: Date, viewer: MaintenanceViewer) {
  const { confirmAfterDays } = site.maintenance;
  const state = confirmationState(request, now, confirmAfterDays);
  const reporter = request.reporterId === viewer.id;
  const labels = {
    pending: reporter ? undefined : `Esperando que quien la reportó confirme (hasta ${confirmAfterDays} días).`,
    reporter: "Quien la reportó confirmó que quedó resuelta.",
    manager: "La gestión la cerró definitivamente.",
    auto: `Se dio por confirmada: nadie indicó lo contrario en ${confirmAfterDays} días.`,
  } as const;
  return {
    ask: state === "pending" && reporter,
    close: viewer.manager && !reporter && (state === "pending" || state === "auto"),
    label: state ? labels[state] : undefined,
  };
}

export const statusOptions = (request: MaintenanceRequest): Option[] =>
  nextStatuses[request.status].map((status) => ({ value: status, label: statusLabels[status] }));

export const categoryOptions: Option[] = site.maintenance.categories.map((c) => ({ value: c.id, label: c.label }));

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Aviso del inicio para la gestión, ej: "2 urgentes · 1 vencida (pasó su plazo)". */
export function maintenanceAlertLabel({ urgent, overdue }: { urgent: number; overdue: number }): string {
  return [
    urgent > 0 ? plural(urgent, "solicitud urgente pendiente", "solicitudes urgentes pendientes") : undefined,
    overdue > 0 ? plural(overdue, "vencida (pasó su plazo)", "vencidas (pasó su plazo)") : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
}
