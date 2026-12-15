"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { site } from "@/lib/site";
import {
  canEditAnnouncement,
  documentName,
  documentSize,
  isPdf,
  MAX_TEMPLATES,
  parseAnnouncementTemplate,
  parseAnnouncement,
  parseAnnouncementEdit,
  resolvedLabel,
} from "@/lib/announcements";
import {
  addAnnouncementPhoto,
  createAnnouncement,
  deleteAnnouncement,
  deleteAnnouncementTemplate,
  getAnnouncement,
  getAnnouncementAuthorId,
  getAnnouncementTemplates,
  getEnabledFeatures,
  getUnits,
  markAnnouncementRead,
  publishAnnouncement,
  resolveAnnouncement,
  saveAnnouncementTemplate,
  setAnnouncementDocument,
  updateAnnouncement,
} from "@/lib/data";
import { localDate } from "@/lib/datetime";
import { setFlash } from "@/lib/flash";
import { announcementHref } from "@/lib/navigation";
import { readPhotoUpload } from "@/lib/photos";
import { can } from "@/lib/roles";
import { getSession, getVisibleModules, type Session } from "@/lib/session";
import type { ActionResult } from "@/components/ui/action-result";
import type { AnnouncementDraft } from "@/components/announcements/AnnouncementComposer";
import type { AnnouncementFormState, TemplateFormState } from "@/components/announcements/types";
import { ANNOUNCEMENTS_HREF, announcementViewer } from "./view";

const off = { status: "error", message: "Avisos está desactivado por la administración." } as const;
const forbidden = { status: "error", message: "Tu perfil no puede hacer esto en Avisos." } as const;
const gone = { status: "error", message: "El aviso ya no existe." } as const;
const review = "Revisa los campos marcados en rojo.";

async function announcementSession(): Promise<Session | null> {
  const [session, modules] = await Promise.all([getSession(), getVisibleModules()]);
  return modules.announcements ? session : null;
}

/** Los avisos se ven en el listado, en su página y en el inicio. */
function refreshAnnouncements() {
  revalidatePath(ANNOUNCEMENTS_HREF, "layout");
  revalidatePath("/");
}

/** Un borrador de quien lo escribe: después de publicarlo, sus archivos ya no cambian (la base repite la regla). */
async function ownDraft(session: Session, id: string): Promise<boolean> {
  if (!can(session.resident, "announcements:publish")) return false;
  if ((await getAnnouncementAuthorId(id)) !== session.resident.id) return false;
  return (await getAnnouncement(id, announcementViewer(session, new Date()))) === null;
}

/**
 * Publicar va por pasos, como en el muro: se crea un borrador, se sube cada foto (y el documento) y al final se
 * publica y se avisa. Así una foto que falla no deja un aviso a medias a la vista.
 */
export async function startAnnouncementAction(
  draft: AnnouncementDraft,
): Promise<AnnouncementFormState & { id?: string }> {
  const session = await announcementSession();
  if (!session) return off;
  if (!can(session.resident, "announcements:publish")) return forbidden;
  const { maxPhotos } = site.announcements;
  if (!Number.isInteger(draft.photoCount) || draft.photoCount < 0 || draft.photoCount > maxPhotos)
    return { status: "error", message: `Puedes subir hasta ${maxPhotos} fotos.` };
  const [units, features] = await Promise.all([getUnits(), getEnabledFeatures()]);
  const parsed = parseAnnouncement(
    { ...draft, push: draft.push === true && features.pushNotices },
    localDate(new Date(), site.timeZone),
    (id) => units.some((unit) => unit.id === id),
  );
  if (!parsed.ok) return { status: "error", message: review, fieldErrors: parsed.errors };
  const created = await createAnnouncement(parsed.input, session.resident);
  if (!created.ok) return { status: "error", message: created.message };
  return { status: "success", message: "", id: created.id };
}

/** Recibe una foto ya comprimida y la valida de nuevo: tipo real, dimensiones y peso. */
export async function uploadAnnouncementPhotoAction(formData: FormData): Promise<ActionResult> {
  const session = await announcementSession();
  if (!session) return off;
  const id = String(formData.get("id") ?? "");
  const sortOrder = Number(formData.get("sortOrder"));
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder >= site.announcements.maxPhotos)
    return { status: "error", message: "La foto no llegó bien. Inténtalo de nuevo." };
  if (!(await ownDraft(session, id))) return forbidden;
  const upload = await readPhotoUpload(formData.get("photo"), formData.get("thumb"), site.announcements);
  if (!upload.ok) return { status: "error", message: upload.message };
  const added = await addAnnouncementPhoto(id, { ...upload.photo, sortOrder });
  return added.ok ? { status: "success", message: "" } : { status: "error", message: added.message };
}

export async function uploadAnnouncementDocumentAction(formData: FormData): Promise<ActionResult> {
  const session = await announcementSession();
  if (!session) return off;
  const id = String(formData.get("id") ?? "");
  const file = formData.get("document");
  if (!(await ownDraft(session, id))) return forbidden;
  if (!(file instanceof File)) return { status: "error", message: "El documento no llegó bien. Inténtalo de nuevo." };
  const { maxDocumentBytes } = site.announcements;
  if (file.size > maxDocumentBytes)
    return { status: "error", message: `El PDF no puede pesar más de ${documentSize(maxDocumentBytes)}.` };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isPdf(bytes)) return { status: "error", message: "El archivo no es un PDF." };
  const saved = await setAnnouncementDocument(id, { name: documentName(file.name), bytes });
  return saved.ok ? { status: "success", message: "" } : { status: "error", message: saved.message };
}

export async function publishAnnouncementAction(id: string): Promise<ActionResult> {
  const session = await announcementSession();
  if (!session) return off;
  if (!(await ownDraft(session, id))) return forbidden;
  const published = await publishAnnouncement(id);
  if (!published.ok) return { status: "error", message: published.message };
  refreshAnnouncements();
  return { status: "success", message: "Aviso publicado." };
}

/** Si falla la subida, el borrador se descarta para no dejar restos. */
export async function discardAnnouncementAction(id: string): Promise<void> {
  const session = await announcementSession();
  if (session && (await ownDraft(session, id))) await deleteAnnouncement(id);
}

export async function updateAnnouncementAction(
  _prev: AnnouncementFormState,
  formData: FormData,
): Promise<AnnouncementFormState> {
  const session = await announcementSession();
  if (!session) return off;
  const field = (name: string) => String(formData.get(name) ?? "");
  const viewer = announcementViewer(session, new Date());
  const item = await getAnnouncement(field("id"), viewer);
  if (!item) return gone;
  if (!canEditAnnouncement(session.resident, item)) return forbidden;
  const parsed = parseAnnouncementEdit(
    {
      title: field("title"),
      body: field("body"),
      eventOn: field("eventOn"),
      fromTime: field("fromTime"),
      toTime: field("toTime"),
      visibleUntil: field("visibleUntil"),
    },
    viewer.today,
    item,
  );
  if (!parsed.ok) return { status: "error", message: review, fieldErrors: parsed.errors };
  const saved = await updateAnnouncement(item.id, parsed.input);
  if (!saved.ok) return { status: "error", message: saved.message };
  refreshAnnouncements();
  // * Vuelve al aviso: el mensaje se muestra allá.
  await setFlash("Cambios guardados.");
  redirect(announcementHref(item.id));
}

/**
 * Ya terminó o ya apareció (o se vuelve a mostrar). Cualquiera que publique: el turno de la mañana encontró las
 * llaves y el de la noche las entrega.
 */
export async function resolveAnnouncementAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await announcementSession();
  if (!session) return off;
  if (!can(session.resident, "announcements:publish")) return forbidden;
  const item = await getAnnouncement(String(formData.get("id") ?? ""), announcementViewer(session, new Date()));
  if (!item) return gone;
  const resolved = formData.get("resolved") === "true";
  const saved = await resolveAnnouncement(item.id, resolved);
  if (!saved.ok) return { status: "error", message: saved.message };
  refreshAnnouncements();
  refresh();
  return {
    status: "success",
    message: resolved ? `Aviso cerrado: ${resolvedLabel(item.kind).toLowerCase()}.` : "El aviso se muestra de nuevo.",
  };
}

export async function deleteAnnouncementAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await announcementSession();
  if (!session) return off;
  const item = await getAnnouncement(String(formData.get("id") ?? ""), announcementViewer(session, new Date()));
  if (!item) return gone;
  if (!canEditAnnouncement(session.resident, item)) return forbidden;
  const deleted = await deleteAnnouncement(item.id);
  if (!deleted.ok) return { status: "error", message: deleted.message };
  refreshAnnouncements();
  await setFlash("Aviso borrado.");
  redirect(ANNOUNCEMENTS_HREF);
}

/** Al abrir el aviso: queda leído, también en la campana. */
export async function markAnnouncementReadAction(id: string): Promise<void> {
  const session = await announcementSession();
  if (!session) return;
  const item = await getAnnouncement(id, announcementViewer(session, new Date()));
  if (!item || item.read) return;
  await markAnnouncementRead(item.id, session.resident.id);
  refreshAnnouncements();
  refresh();
}

// * ---------- Avisos rápidos ----------

async function templateSession(): Promise<Session | typeof off | typeof forbidden> {
  const session = await announcementSession();
  if (!session) return off;
  return can(session.resident, "announcements:templates") ? session : forbidden;
}

/** Crea un aviso rápido o, con `id`, lo corrige. */
export async function saveAnnouncementTemplateAction(
  _prev: TemplateFormState,
  formData: FormData,
): Promise<TemplateFormState> {
  const session = await templateSession();
  if ("status" in session) return session;
  const field = (name: string) => String(formData.get(name) ?? "");
  const id = field("id") || undefined;
  if (!id && (await getAnnouncementTemplates()).length >= MAX_TEMPLATES)
    return { status: "error", message: `Puedes tener hasta ${MAX_TEMPLATES} avisos rápidos: borra uno que no uses.` };
  const features = await getEnabledFeatures();
  const parsed = parseAnnouncementTemplate({
    kind: field("kind"),
    title: field("title"),
    body: field("body"),
    visibleDays: field("visibleDays"),
    push: features.pushNotices && formData.get("push") === "on",
  });
  if (!parsed.ok) return { status: "error", message: review, fieldErrors: parsed.errors };
  const saved = await saveAnnouncementTemplate(parsed.input, id);
  if (!saved.ok) return { status: "error", message: saved.message };
  revalidatePath(ANNOUNCEMENTS_HREF, "layout");
  refresh();
  return {
    status: "success",
    message: id ? `Aviso rápido "${parsed.input.title}" guardado.` : `Aviso rápido "${parsed.input.title}" agregado.`,
  };
}

export async function deleteAnnouncementTemplateAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await templateSession();
  if ("status" in session) return session;
  const deleted = await deleteAnnouncementTemplate(String(formData.get("id") ?? ""));
  if (!deleted.ok) return { status: "error", message: deleted.message };
  revalidatePath(ANNOUNCEMENTS_HREF, "layout");
  refresh();
  return { status: "success", message: "Aviso rápido borrado." };
}
