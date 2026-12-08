import { z } from "zod";
import { REQUIRED_MESSAGE, requiredChoice, requiredEnum, requiredText } from "@/lib/form-schemas";
import type {
  MaintenanceInput,
  MaintenancePriority,
  MaintenanceRequest,
  MaintenanceScope,
  MaintenanceStatus,
  MaintenanceStatusChange,
} from "@/types/content";
import type { MaintenanceCategory } from "@/types/site";

/**
 * Reglas de mantención: textos de estados, qué cambios de estado se permiten, filtros del listado,
 * validar lo que se reporta y lo que anota la gestión, y quién ve cada solicitud (la base lo vuelve
 * a exigir con RLS; esto es para el modo demo, la interfaz y el servidor).
 */

export const MAX_TITLE = 120;
export const MAX_DESCRIPTION = 2000;
export const MAX_NOTE = 500;
export const MAX_ASSIGNEE = 120;
/** Tope de costo (mil millones de pesos): evita un número escrito de más. */
export const MAX_AMOUNT = 1_000_000_000;

export const statusLabels: Record<MaintenanceStatus, string> = {
  open: "Abierta",
  in_progress: "En progreso",
  resolved: "Resuelta",
  discarded: "Descartada",
};

export const priorityLabels: Record<MaintenancePriority, string> = { normal: "Normal", urgent: "Urgente" };

export const scopeLabels: Record<MaintenanceScope, string> = { common: "Espacio común", unit: "Vivienda" };

export const statuses = Object.keys(statusLabels) as MaintenanceStatus[];

/** Una solicitud pendiente (abierta o en progreso). */
export const isPending = (status: MaintenanceStatus) => status === "open" || status === "in_progress";

/**
 * Cambios de estado permitidos, con el más probable primero (es el que ofrece el formulario): una
 * abierta se toma, una en progreso se resuelve. Una cerrada (resuelta o descartada) solo se reabre.
 */
export const nextStatuses: Record<MaintenanceStatus, MaintenanceStatus[]> = {
  open: ["in_progress", "resolved", "discarded"],
  in_progress: ["resolved", "discarded", "open"],
  resolved: ["open"],
  discarded: ["open"],
};

export function canChangeStatus(from: MaintenanceStatus, to: MaintenanceStatus): boolean {
  return nextStatuses[from].includes(to);
}

/** Quién ve una solicitud: las comunes, todos; las de una vivienda, esa vivienda, quien la reportó y la gestión. */
export function canSeeMaintenance(
  request: Pick<MaintenanceRequest, "scope" | "unitId" | "reporterId">,
  viewer: { id: string; unitIds: string[]; manager: boolean },
): boolean {
  return (
    request.scope === "common" ||
    viewer.manager ||
    request.reporterId === viewer.id ||
    (request.unitId !== undefined && viewer.unitIds.includes(request.unitId))
  );
}

/** Filtros del listado. `slug`: cómo va en la URL (?estado=pendientes), en español como las rutas. */
export type MaintenanceFilter = "pending" | "closed" | "all";

export const maintenanceFilters: Record<
  MaintenanceFilter,
  { slug: string; label: string; statuses: MaintenanceStatus[] }
> = {
  pending: { slug: "pendientes", label: "Pendientes", statuses: ["open", "in_progress"] },
  closed: { slug: "cerradas", label: "Cerradas", statuses: ["resolved", "discarded"] },
  all: { slug: "todas", label: "Todas", statuses },
};

export const scopeFilters: Record<MaintenanceScope, { slug: string; label: string }> = {
  common: { slug: "comunes", label: "Espacios comunes" },
  unit: { slug: "vivienda", label: "Mi vivienda" },
};

/** Filtros de la URL, con valores por defecto si no vienen o no sirven. */
export function parseMaintenanceParams(params: Record<string, string | string[] | undefined>): {
  filter: MaintenanceFilter;
  scope?: MaintenanceScope;
} {
  const value = (key: string) => (typeof params[key] === "string" ? params[key] : undefined);
  const bySlug = <K extends string>(options: Record<K, { slug: string }>, slug: string | undefined) =>
    (Object.keys(options) as K[]).find((key) => options[key].slug === slug);
  return {
    filter: bySlug(maintenanceFilters, value("estado")) ?? "pending",
    scope: bySlug(scopeFilters, value("tipo")),
  };
}

export type MaintenanceFormFields = {
  title: string;
  description: string;
  category: string;
  priority: string;
  scope: string;
  unitId: string;
};
export type MaintenanceField = keyof MaintenanceFormFields;
export type MaintenanceFieldErrors = Partial<Record<MaintenanceField, string>>;
export type ParsedMaintenance =
  { ok: true; input: MaintenanceInput } | { ok: false; message: string; fieldErrors: MaintenanceFieldErrors };

/**
 * Valida lo que se reporta. Una de vivienda debe ser de una vivienda que quien reporta puede usar
 * (la suya; el personal, cualquiera).
 */
export function parseMaintenanceRequest(
  fields: MaintenanceFormFields,
  context: { categories: MaintenanceCategory[]; unitIds: string[] },
): ParsedMaintenance {
  const schema = z.object({
    title: requiredText("título", MAX_TITLE),
    description: z.string().trim().max(MAX_DESCRIPTION, `Como máximo ${MAX_DESCRIPTION} caracteres.`),
    category: requiredChoice((id) => context.categories.some((c) => c.id === id), "Elige una categoría."),
    priority: requiredEnum(["normal", "urgent"], "Elige la prioridad."),
    scope: requiredEnum(["common", "unit"], "Indica si es de un espacio común o de una vivienda."),
  });
  const parsed = schema.safeParse(fields);
  const fieldErrors: MaintenanceFieldErrors = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as MaintenanceField | undefined;
      if (field && !fieldErrors[field]) fieldErrors[field] = issue.message;
    }
  }
  // * La vivienda se valida aparte y siempre: depende del tipo elegido.
  if (fields.scope === "unit" && !context.unitIds.includes(fields.unitId))
    fieldErrors.unitId = fields.unitId ? "Elige la vivienda." : REQUIRED_MESSAGE;
  const first = Object.values(fieldErrors)[0];
  if (!parsed.success || first) return { ok: false, message: first ?? "Revisa los datos.", fieldErrors };
  const { title, description, category, priority, scope } = parsed.data;
  return {
    ok: true,
    input: { title, description, category, priority, scope, unitId: scope === "unit" ? fields.unitId : undefined },
  };
}

/** "25.000", "$25.000" o "25000" → 25000. Vacío → undefined; si no es un monto válido, null. */
export function parseAmount(value: string): number | undefined | null {
  const digits = value.replace(/[$.\s]/g, "");
  if (!digits) return undefined;
  if (!/^\d+$/.test(digits)) return null;
  const amount = Number(digits);
  return amount <= MAX_AMOUNT ? amount : null;
}

/** Valida el cambio de estado que anota la gestión. */
export function parseStatusChange(
  fields: { status: string; note: string; assignee: string; provider: string; amount: string },
  from: MaintenanceStatus,
): { ok: true; change: MaintenanceStatusChange } | { ok: false; message: string } {
  const status = fields.status as MaintenanceStatus;
  if (!statuses.includes(status) || !canChangeStatus(from, status)) {
    return { ok: false, message: `Desde "${statusLabels[from]}" no se puede pasar a ese estado.` };
  }
  const text = (value: string, max: number, label: string) => {
    const clean = value.trim();
    return clean.length > max ? { error: `${label}: como máximo ${max} caracteres.` } : { value: clean || undefined };
  };
  const note = text(fields.note, MAX_NOTE, "La nota");
  const assignee = text(fields.assignee, MAX_ASSIGNEE, "El responsable");
  const provider = text(fields.provider, MAX_ASSIGNEE, "El proveedor");
  const amount = parseAmount(fields.amount);
  const error = note.error ?? assignee.error ?? provider.error;
  if (error) return { ok: false, message: error };
  if (amount === null) return { ok: false, message: "Escribe el costo en pesos, solo números (ej: 25.000)." };
  return {
    ok: true,
    change: { status, note: note.value, assignee: assignee.value, provider: provider.value, amount },
  };
}

/** $25.000 */
export function formatAmount(amount: number, locale = "es-CL"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency: "CLP", maximumFractionDigits: 0 }).format(amount);
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Plazo para resolverla según su prioridad (`config.maintenance.dueHours`). */
export function maintenanceDueAt(
  request: Pick<MaintenanceRequest, "createdAt" | "priority">,
  dueHours: Record<MaintenancePriority, number>,
): Date {
  return new Date(new Date(request.createdAt).getTime() + dueHours[request.priority] * HOUR);
}

/** Vencida: sigue pendiente y ya pasó su plazo. */
export function isOverdue(
  request: Pick<MaintenanceRequest, "createdAt" | "priority" | "status">,
  now: Date,
  dueHours: Record<MaintenancePriority, number>,
): boolean {
  return isPending(request.status) && now > maintenanceDueAt(request, dueHours);
}

/**
 * Confirmación de una resuelta: `pending` mientras quien reportó puede responder; `reporter` si la
 * confirmó él; `manager` si la cerró la gestión; `auto` si pasaron los días sin respuesta (no hace
 * falta una tarea en la base: se calcula al leer). null si no está resuelta.
 */
export type ConfirmationState = "pending" | "reporter" | "manager" | "auto";

export function confirmationState(
  request: Pick<MaintenanceRequest, "status" | "resolvedAt" | "confirmedAt" | "confirmedByReporter">,
  now: Date,
  confirmAfterDays: number,
): ConfirmationState | null {
  if (request.status !== "resolved") return null;
  if (request.confirmedAt) return request.confirmedByReporter ? "reporter" : "manager";
  const resolvedAt = request.resolvedAt ? new Date(request.resolvedAt).getTime() : now.getTime();
  return now.getTime() - resolvedAt > confirmAfterDays * DAY ? "auto" : "pending";
}

/** Aviso de la gestión en el inicio: pendientes urgentes y vencidas (una puede ser ambas). */
export function maintenanceAlerts(
  requests: Pick<MaintenanceRequest, "createdAt" | "priority" | "status">[],
  now: Date,
  dueHours: Record<MaintenancePriority, number>,
): { urgent: number; overdue: number } {
  const pending = requests.filter((request) => isPending(request.status));
  return {
    urgent: pending.filter((request) => request.priority === "urgent").length,
    overdue: pending.filter((request) => isOverdue(request, now, dueHours)).length,
  };
}

export const MAX_COMMENT = 1000;

/** Pregunta o respuesta: texto de 1 a MAX_COMMENT caracteres. */
export function parseMaintenanceComment(value: string): { ok: true; body: string } | { ok: false; message: string } {
  const body = value.trim();
  if (!body) return { ok: false, message: "Escribe tu pregunta o respuesta." };
  if (body.length > MAX_COMMENT) return { ok: false, message: `Como máximo ${MAX_COMMENT} caracteres.` };
  return { ok: true, body };
}

/** Puede preguntar o responder: la gestión, quien reportó y, en las de vivienda, esa vivienda. */
export function canCommentMaintenance(
  request: Pick<MaintenanceRequest, "scope" | "unitId" | "reporterId">,
  viewer: { id: string; unitIds: string[]; manager: boolean },
): boolean {
  return (
    viewer.manager ||
    request.reporterId === viewer.id ||
    (request.scope === "unit" && request.unitId !== undefined && viewer.unitIds.includes(request.unitId))
  );
}
