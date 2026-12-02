"use server";

import { refresh, revalidatePath } from "next/cache";
import { site } from "@/lib/site";
import {
  addMaintenancePhoto,
  changeMaintenanceStatus,
  createMaintenanceRequest,
  getEnabledModules,
  getMaintenanceRequest,
  getUnits,
  updateMaintenanceDetails,
} from "@/lib/data";
import {
  parseMaintenanceRequest,
  parseStatusChange,
  statusLabels,
  type MaintenanceField,
  type MaintenanceFormFields,
} from "@/lib/maintenance";
import { validatePhoto } from "@/lib/photos";
import { can } from "@/lib/roles";
import { getSession, type Session } from "@/lib/session";
import type { MaintenancePriority, MaintenanceScope } from "@/types/content";
import type { ActionResult } from "@/components/ui/action-result";
import { MAINTENANCE_HREF, maintenanceViewer, reportableUnitIds } from "./view";

/**
 * * Mantención: reportan todos; gestionan comité y administración (`maintenance:manage`). Cada acción
 * * vuelve a validar sesión, módulo encendido y reglas; con Supabase, RLS lo exige otra vez.
 */

const off = { status: "error", message: "Mantención está desactivada por la administración." } as const;
const forbidden = { status: "error", message: "Tu perfil no puede gestionar mantención." } as const;

async function maintenanceSession(): Promise<Session | null> {
  const [session, modules] = await Promise.all([getSession(), getEnabledModules()]);
  return modules.maintenance ? session : null;
}

/** Paso 1 de reportar: valida y crea la solicitud. Las fotos llegan después, de a una. */
export async function startMaintenanceAction(
  fields: MaintenanceFormFields,
): Promise<
  | { status: "success"; message: string; id: string }
  | { status: "error"; message: string; fieldErrors?: Partial<Record<MaintenanceField, string>> }
> {
  const session = await maintenanceSession();
  if (!session) return off;
  const parsed = parseMaintenanceRequest(fields, {
    categories: site.maintenance.categories,
    unitIds: await reportableUnitIds(session),
  });
  if (!parsed.ok) return { status: "error", message: parsed.message, fieldErrors: parsed.fieldErrors };
  const id = await createMaintenanceRequest(parsed.input, { id: session.resident.id, name: session.resident.name });
  revalidatePath(MAINTENANCE_HREF, "layout");
  return { status: "success", message: `Solicitud enviada: ${parsed.input.title}.`, id };
}

/** Paso 2: una foto ya comprimida; se vuelve a validar (tipo real, dimensiones y peso). */
export async function uploadMaintenancePhotoAction(formData: FormData): Promise<ActionResult> {
  const session = await maintenanceSession();
  if (!session) return off;
  const requestId = String(formData.get("requestId") ?? "");
  const sortOrder = Number(formData.get("sortOrder"));
  const file = formData.get("photo");
  const rules = site.maintenance;
  if (
    !(file instanceof Blob) ||
    !Number.isInteger(sortOrder) ||
    sortOrder < 0 ||
    sortOrder >= rules.maxPhotosPerRequest
  ) {
    return { status: "error", message: "La foto no llegó bien." };
  }
  const request = await getMaintenanceRequest(requestId, maintenanceViewer(session));
  // * Solo quien la reportó o la gestión (con Supabase, RLS lo vuelve a exigir).
  if (!request || (request.reporterId !== session.resident.id && !can(session.resident.role, "maintenance:manage"))) {
    return forbidden;
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const photo = validatePhoto(bytes, rules);
  if (!photo.ok) return { status: "error", message: photo.message };
  await addMaintenancePhoto(requestId, {
    bytes,
    type: photo.info.type,
    width: photo.info.width,
    height: photo.info.height,
    sortOrder,
  });
  return { status: "success", message: "" };
}

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "");

/** La gestión cambia el estado, anota el responsable y una nota y, al resolver, proveedor y costo. */
export async function changeMaintenanceStatusAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await maintenanceSession();
  if (!session) return off;
  if (!can(session.resident.role, "maintenance:manage")) return forbidden;
  const request = await getMaintenanceRequest(field(formData, "id"), maintenanceViewer(session));
  if (!request) return { status: "error", message: "La solicitud ya no existe." };
  const parsed = parseStatusChange(
    {
      status: field(formData, "status"),
      note: field(formData, "note"),
      assignee: field(formData, "assignee"),
      provider: field(formData, "provider"),
      amount: field(formData, "amount"),
    },
    request.status,
  );
  if (!parsed.ok) return { status: "error", message: parsed.message };
  const result = await changeMaintenanceStatus(request.id, parsed.change, { name: session.resident.name });
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath(MAINTENANCE_HREF, "layout");
  refresh();
  return {
    status: "success",
    message: `"${request.title}" quedó ${statusLabels[parsed.change.status].toLowerCase()}.`,
  };
}

/** La gestión corrige categoría, prioridad o tipo. */
export async function updateMaintenanceDetailsAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await maintenanceSession();
  if (!session) return off;
  if (!can(session.resident.role, "maintenance:manage")) return forbidden;
  const request = await getMaintenanceRequest(field(formData, "id"), maintenanceViewer(session));
  if (!request) return { status: "error", message: "La solicitud ya no existe." };
  const scope = field(formData, "scope") as MaintenanceScope;
  const priority = field(formData, "priority") as MaintenancePriority;
  const category = field(formData, "category");
  const unitId = field(formData, "unitId");
  const units = await getUnits();
  if (!site.maintenance.categories.some((c) => c.id === category))
    return { status: "error", message: "Elige una categoría." };
  if (priority !== "normal" && priority !== "urgent") return { status: "error", message: "Elige la prioridad." };
  if (scope !== "common" && scope !== "unit") return { status: "error", message: "Elige el tipo." };
  if (scope === "unit" && !units.some((u) => u.id === unitId))
    return { status: "error", message: "Elige la vivienda." };
  const result = await updateMaintenanceDetails(request.id, {
    category,
    priority,
    scope,
    unitId: scope === "unit" ? unitId : undefined,
  });
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath(MAINTENANCE_HREF, "layout");
  refresh();
  return { status: "success", message: "Datos de la solicitud corregidos." };
}
