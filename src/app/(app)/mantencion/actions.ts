"use server";

import { refresh, revalidatePath } from "next/cache";
import { after } from "next/server";
import { site } from "@/lib/site";
import {
  addMaintenanceComment,
  addMaintenancePhoto,
  changeMaintenanceStatus,
  confirmMaintenance,
  createMaintenanceRequest,
  editOwnMaintenance,
  getEnabledFeatures,
  getEnabledModules,
  getMaintenanceAlertEmails,
  getMaintenanceReporterEmail,
  getMaintenanceRequest,
  getUnits,
  setMaintenanceSupport,
  updateMaintenanceDetails,
  withdrawOwnMaintenance,
} from "@/lib/data";
import { sendEmail } from "@/lib/email";
import {
  canCommentMaintenance,
  confirmationState,
  isPending,
  parseMaintenanceComment,
  parseMaintenanceRequest,
  parseStatusChange,
  statusLabels,
  type MaintenanceField,
  type MaintenanceFormFields,
} from "@/lib/maintenance";
import { maintenanceEmail, type MaintenanceNotice } from "@/lib/notifications";
import { nextPhotoSortOrder, validatePhoto } from "@/lib/photos";
import { can } from "@/lib/roles";
import { getSession, type Session } from "@/lib/session";
import type { MaintenancePriority, MaintenanceRequest, MaintenanceScope } from "@/types/content";
import type { ActionResult } from "@/components/ui/action-result";
import { MAINTENANCE_HREF, maintenanceHref, maintenanceViewer, placeLabel, reportableUnitIds } from "./view";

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

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "");

function done(message: string): ActionResult {
  revalidatePath(MAINTENANCE_HREF, "layout");
  refresh();
  return { status: "success", message };
}

/**
 * * Correos de mantención (sección `maintenanceEmails`, apagable en Administración). Los destinatarios
 * * se leen con la sesión; el envío va después de responder (`after`) para no demorar a quien actúa.
 * ! Nunca falla la acción: sin SMTP o en el modo demo, sendEmail no envía nada.
 */
async function emailMaintenance(
  recipients: string[],
  request: Pick<MaintenanceRequest, "id" | "title">,
  notice: MaintenanceNotice,
) {
  if (!recipients.length || !(await getEnabledFeatures()).maintenanceEmails) return;
  const content = maintenanceEmail({
    communityName: site.name,
    requestTitle: request.title,
    url: new URL(maintenanceHref(request.id), site.url).toString(),
    ...notice,
  });
  after(async () => {
    await Promise.all(recipients.map((to) => sendEmail(to, content)));
  });
}

/** Aviso a quien reportó, salvo que sea quien hizo el cambio. */
async function emailReporter(request: MaintenanceRequest, session: Session, notice: MaintenanceNotice) {
  if (!request.reporterId || request.reporterId === session.resident.id) return;
  if (!(await getEnabledFeatures()).maintenanceEmails) return;
  const to = await getMaintenanceReporterEmail(request.id);
  await emailMaintenance(to ? [to] : [], request, notice);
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
  // * Una urgente se avisa al tiro a la administración.
  if (parsed.input.priority === "urgent" && (await getEnabledFeatures()).maintenanceEmails) {
    await emailMaintenance(
      await getMaintenanceAlertEmails(),
      { id, title: parsed.input.title },
      {
        kind: "urgent",
        placeLabel: placeLabel(parsed.input, await getUnits()),
      },
    );
  }
  revalidatePath(MAINTENANCE_HREF, "layout");
  return { status: "success", message: `Solicitud enviada: ${parsed.input.title}.`, id };
}

/**
 * Paso 2: una foto ya comprimida; se vuelve a validar (tipo real, dimensiones y peso). Con
 * `kind=resolution`, una del trabajo hecho (el después), que sube la gestión cuando quiera.
 */
export async function uploadMaintenancePhotoAction(formData: FormData): Promise<ActionResult> {
  const session = await maintenanceSession();
  if (!session) return off;
  const manager = can(session.resident.role, "maintenance:manage");
  const resolution = field(formData, "kind") === "resolution";
  const file = formData.get("photo");
  const rules = site.maintenance;
  if (!(file instanceof Blob)) return { status: "error", message: "La foto no llegó bien." };
  const request = await getMaintenanceRequest(field(formData, "requestId"), maintenanceViewer(session));
  // * Las del problema, quien la reportó o la gestión; las del después, solo la gestión (y RLS otra vez).
  if (!request || !(manager || (!resolution && request.reporterId === session.resident.id))) return forbidden;
  let sortOrder = Number(formData.get("sortOrder"));
  if (resolution) {
    const uploaded = request.photos.filter((photo) => photo.kind === "resolution").length;
    if (uploaded >= rules.maxPhotosPerRequest)
      return { status: "error", message: `Como máximo ${rules.maxPhotosPerRequest} fotos del trabajo hecho.` };
    // * Van después de las del problema; al subir de a una, cada foto lee las anteriores.
    sortOrder = nextPhotoSortOrder(request.photos);
  } else if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder >= rules.maxPhotosPerRequest) {
    return { status: "error", message: "La foto no llegó bien." };
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const photo = validatePhoto(bytes, rules);
  if (!photo.ok) return { status: "error", message: photo.message };
  await addMaintenancePhoto(
    request.id,
    { bytes, type: photo.info.type, width: photo.info.width, height: photo.info.height, sortOrder },
    resolution ? "resolution" : "report",
  );
  return resolution ? done("Foto del trabajo hecho agregada.") : { status: "success", message: "" };
}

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
  if (parsed.change.status !== request.status) {
    await emailReporter(request, session, {
      kind: "status",
      statusLabel: statusLabels[parsed.change.status],
      note: parsed.change.note,
    });
  }
  return done(`"${request.title}" quedó ${statusLabels[parsed.change.status].toLowerCase()}.`);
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
  return done("Datos de la solicitud corregidos.");
}

/** "A mí también me pasa" (sección `maintenanceSupport`): un vecino apoya una común pendiente. */
export async function supportMaintenanceAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await maintenanceSession();
  if (!session) return off;
  if (!(await getEnabledFeatures()).maintenanceSupport)
    return { status: "error", message: '"A mí también me pasa" está desactivado por la administración.' };
  const request = await getMaintenanceRequest(field(formData, "id"), maintenanceViewer(session));
  if (!request || request.scope !== "common" || !isPending(request.status))
    return { status: "error", message: "Solo se apoya un problema común pendiente." };
  if (request.reporterId === session.resident.id)
    return { status: "error", message: "Tú la reportaste: ya está considerada." };
  const supported = field(formData, "supported") === "true";
  const result = await setMaintenanceSupport(request.id, session.resident.id, supported);
  if (!result.ok) return { status: "error", message: result.message };
  return done(supported ? `Sumaste tu apoyo a "${request.title}".` : `Quitaste tu apoyo a "${request.title}".`);
}

/** Pregunta o respuesta: quien reportó (o su vivienda) y la gestión. Si responde la gestión, se avisa. */
export async function commentMaintenanceAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await maintenanceSession();
  if (!session) return off;
  const viewer = maintenanceViewer(session);
  const request = await getMaintenanceRequest(field(formData, "id"), viewer);
  if (!request) return { status: "error", message: "La solicitud ya no existe." };
  if (!canCommentMaintenance(request, viewer))
    return { status: "error", message: "Solo quien la reportó y la gestión conversan en esta solicitud." };
  const parsed = parseMaintenanceComment(field(formData, "body"));
  if (!parsed.ok) return { status: "error", message: parsed.message };
  const result = await addMaintenanceComment(request.id, parsed.body, {
    id: session.resident.id,
    name: session.resident.name,
  });
  if (!result.ok) return { status: "error", message: result.message };
  if (viewer.manager) await emailReporter(request, session, { kind: "reply", message: parsed.body });
  return done("Mensaje enviado.");
}

/** Quien reportó corrige título, detalle, categoría o prioridad mientras siga abierta. */
export async function editOwnMaintenanceAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await maintenanceSession();
  if (!session) return off;
  const request = await getMaintenanceRequest(field(formData, "id"), maintenanceViewer(session));
  if (!request) return { status: "error", message: "La solicitud ya no existe." };
  // * Mismas reglas que al reportar; el tipo y la vivienda no cambian (los corrige la gestión).
  const parsed = parseMaintenanceRequest(
    {
      title: field(formData, "title"),
      description: field(formData, "description"),
      category: field(formData, "category"),
      priority: field(formData, "priority"),
      scope: request.scope,
      unitId: request.unitId ?? "",
    },
    { categories: site.maintenance.categories, unitIds: request.unitId ? [request.unitId] : [] },
  );
  if (!parsed.ok) return { status: "error", message: parsed.message };
  const { title, description, category, priority } = parsed.input;
  const result = await editOwnMaintenance(request.id, session.resident.id, { title, description, category, priority });
  if (!result.ok) return { status: "error", message: result.message };
  return done(`Solicitud corregida: ${title}.`);
}

export async function withdrawOwnMaintenanceAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await maintenanceSession();
  if (!session) return off;
  const request = await getMaintenanceRequest(field(formData, "id"), maintenanceViewer(session));
  if (!request) return { status: "error", message: "La solicitud ya no existe." };
  const result = await withdrawOwnMaintenance(request.id, session.resident.id, { name: session.resident.name });
  if (!result.ok) return { status: "error", message: result.message };
  return done(`Retiraste "${request.title}".`);
}

/**
 * ¿Quedó resuelto? Quien reportó responde dentro del plazo (`confirmAfterDays`; después se da por
 * confirmada sola). La gestión puede cerrarla definitivamente en cualquier momento.
 */
export async function confirmMaintenanceAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await maintenanceSession();
  if (!session) return off;
  const viewer = maintenanceViewer(session);
  const request = await getMaintenanceRequest(field(formData, "id"), viewer);
  if (!request) return { status: "error", message: "La solicitud ya no existe." };
  const state = confirmationState(request, new Date(), site.maintenance.confirmAfterDays);
  const reporter = request.reporterId === session.resident.id;
  const ok = field(formData, "ok") === "true";
  if (reporter ? state !== "pending" : !viewer.manager || !ok || (state !== "pending" && state !== "auto"))
    return { status: "error", message: "Esta solicitud ya no espera confirmación." };
  const note = field(formData, "note").trim().slice(0, 500) || undefined;
  const result = await confirmMaintenance(
    request.id,
    { ok, note },
    { id: session.resident.id, name: session.resident.name, manager: viewer.manager },
  );
  if (!result.ok) return { status: "error", message: result.message };
  if (!reporter) return done(`"${request.title}" quedó cerrada.`);
  return done(ok ? "¡Gracias! Confirmaste que quedó resuelto." : `"${request.title}" se reabrió con tu comentario.`);
}
