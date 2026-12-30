"use server";

import { refresh, revalidatePath } from "next/cache";
import { site } from "@/lib/site";
import {
  addLogbookEntry,
  addLogbookPhoto,
  answerLogbookComplaint,
  closePetReport,
  correctLogbookEntry,
  deleteLogbookPhrase,
  getConciergeSettings,
  getConciergeShift,
  getLogbookEntry,
  getLogbookPhrases,
  getUnits,
  saveLogbookPhrase,
} from "@/lib/data";
import {
  canAnswerLogbook,
  canCorrectLogbook,
  MAX_LOGBOOK_PHRASES,
  parseLogbookAnswer,
  parseLogbookCorrection,
  parseLogbookEntry,
  parseLogbookPhrase,
  type LogbookFields,
} from "@/lib/logbook";
import { moduleHrefs } from "@/lib/navigation";
import { readPhotoUpload } from "@/lib/photos";
import { can } from "@/lib/roles";
import { getSession, getVisibleModules, type Session } from "@/lib/session";
import type { LogbookEntry } from "@/types/content";
import type { ActionResult } from "@/components/ui/action-result";
import type { LogbookFormState } from "@/components/logbook/types";
import { LOGBOOK_HREF } from "./view";

/**
 * * Libro de novedades: la caseta anota y corrige lo suyo en su turno; la administración y el comité habilitado
 * * responden los reclamos. Cada acción vuelve a validar sesión, módulo y permiso (con Supabase, la base otra vez).
 */

const off = { status: "error", message: "El libro de novedades está desactivado o no es para tu perfil." } as const;
const forbidden = { status: "error", message: "Tu perfil no puede hacer esto en el libro." } as const;
const gone = { status: "error", message: "El registro ya no existe." } as const;
const review = "Revisa los campos marcados en rojo.";

async function logbookSession(): Promise<Session | null> {
  const [session, modules] = await Promise.all([getSession(), getVisibleModules()]);
  return modules.logbook ? session : null;
}

function changed() {
  revalidatePath(LOGBOOK_HREF, "layout");
  refresh();
}

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "");

/** Si quien pide lo puede corregir (y subirle fotos): lo escribió, con el mismo conserje y en su turno. */
async function correctable(session: Session, entry: LogbookEntry): Promise<boolean> {
  const [shift, settings] = await Promise.all([getConciergeShift(), getConciergeSettings()]);
  return canCorrectLogbook(session.resident, entry, {
    now: new Date(),
    conciergeId: shift?.conciergeId ?? null,
    shiftTimes: settings.shiftTimes,
    timeZone: site.timeZone,
  });
}

const isUnitOf = async () => {
  const units = await getUnits();
  return (id: string) => units.some((unit) => unit.id === id);
};

/**
 * Cierra los avisos de vecinos que quedaron en la novedad ("La conserjería lo dejó anotado"). Si otro ya cerró uno, da
 * igual: la novedad ya está anotada.
 */
async function closeReports(session: Session, ids: string[]) {
  if (!ids.length || !can(session.resident, "pets:report-any")) return;
  for (const id of ids) await closePetReport(id, "logbook", session.resident.id);
  revalidatePath(moduleHrefs.pets, "layout");
}

const isReportIds = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length <= 20 && value.every((id) => typeof id === "string" && /^[\w-]{1,64}$/.test(id));

/** Anota en el libro. Las fotos se suben después, de a una, con `uploadLogbookPhotoAction`. */
export async function addLogbookEntryAction(
  fields: LogbookFields,
  photoCount: number,
  reportIds: string[] = [],
): Promise<LogbookFormState & { id?: string }> {
  const session = await logbookSession();
  if (!session) return off;
  if (!can(session.resident, "logbook:write")) return forbidden;
  const { maxPhotos } = site.logbook;
  if (!Number.isInteger(photoCount) || photoCount < 0 || photoCount > maxPhotos)
    return { status: "error", message: `Puedes subir hasta ${maxPhotos} fotos.` };
  const parsed = parseLogbookEntry(fields, new Date(), site.timeZone, await isUnitOf());
  if (!parsed.ok) return { status: "error", message: review, fieldErrors: parsed.errors };
  const added = await addLogbookEntry(parsed.input, session.resident);
  if (!added.ok) return { status: "error", message: added.message };
  if (isReportIds(reportIds)) await closeReports(session, reportIds);
  changed();
  return {
    status: "success",
    message: parsed.input.kind === "complaint" ? "Reclamo anotado." : "Novedad anotada.",
    id: added.id,
  };
}

/** Recibe una foto ya comprimida y la valida de nuevo: tipo real, dimensiones y peso. */
export async function uploadLogbookPhotoAction(formData: FormData): Promise<ActionResult> {
  const session = await logbookSession();
  if (!session) return off;
  const sortOrder = Number(formData.get("sortOrder"));
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder >= site.logbook.maxPhotos)
    return { status: "error", message: "La foto no llegó bien. Inténtalo de nuevo." };
  const entry = await getLogbookEntry(field(formData, "id"));
  if (!entry) return gone;
  if (!(await correctable(session, entry))) return forbidden;
  const upload = await readPhotoUpload(formData.get("photo"), formData.get("thumb"), site.logbook);
  if (!upload.ok) return { status: "error", message: upload.message };
  const added = await addLogbookPhoto(entry.id, { ...upload.photo, sortOrder });
  if (!added.ok) return { status: "error", message: added.message };
  changed();
  return { status: "success", message: "" };
}

/** Corrige lo anotado: lo anterior queda a la vista como versión. */
export async function correctLogbookAction(_prev: LogbookFormState, formData: FormData): Promise<LogbookFormState> {
  const session = await logbookSession();
  if (!session) return off;
  const entry = await getLogbookEntry(field(formData, "id"));
  if (!entry) return gone;
  if (!(await correctable(session, entry)))
    return { status: "error", message: "Solo quien lo anotó lo corrige, y en su turno." };
  const parsed = parseLogbookCorrection(
    { activity: field(formData, "activity"), notes: field(formData, "notes"), unitId: field(formData, "unitId") },
    entry.kind,
    await isUnitOf(),
  );
  if (!parsed.ok) return { status: "error", message: review, fieldErrors: parsed.errors };
  const saved = await correctLogbookEntry(entry.id, parsed.input);
  if (!saved.ok) return { status: "error", message: saved.message };
  changed();
  return { status: "success", message: "Registro corregido." };
}

/** Responde un reclamo; con `close`, lo cierra. Con `reopen`, lo vuelve a abrir sin cambiar la respuesta. */
export async function answerLogbookAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await logbookSession();
  if (!session) return off;
  const entry = await getLogbookEntry(field(formData, "id"));
  if (!entry || entry.kind !== "complaint") return { status: "error", message: "El reclamo ya no existe." };
  if (!canAnswerLogbook(session.resident, entry)) return forbidden;
  const intent = field(formData, "intent");
  const reopen = intent === "reopen";
  const parsed = reopen
    ? { ok: true as const, response: "" }
    : parseLogbookAnswer(field(formData, "response"), Boolean(entry.response));
  if (!parsed.ok) return { status: "error", message: parsed.error };
  const close = intent === "close";
  const saved = await answerLogbookComplaint(entry.id, { response: parsed.response, close }, session.resident);
  if (!saved.ok) return { status: "error", message: saved.message };
  changed();
  return {
    status: "success",
    message: reopen ? "Reclamo reabierto." : close ? "Reclamo cerrado." : "Respuesta guardada.",
  };
}

// * ---------- Frases rápidas ----------

async function phraseSession(): Promise<Session | typeof off | typeof forbidden> {
  const session = await logbookSession();
  if (!session) return off;
  return can(session.resident, "logbook:phrases") ? session : forbidden;
}

/** Crea una frase rápida o, con `id`, la corrige. */
export async function saveLogbookPhraseAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await phraseSession();
  if ("status" in session) return session;
  const id = field(formData, "id") || undefined;
  if (!id && (await getLogbookPhrases()).length >= MAX_LOGBOOK_PHRASES)
    return { status: "error", message: `Puedes tener hasta ${MAX_LOGBOOK_PHRASES} frases: borra una que no uses.` };
  const parsed = parseLogbookPhrase(field(formData, "text"), field(formData, "notes"));
  if (!parsed.ok) return { status: "error", message: parsed.error };
  const saved = await saveLogbookPhrase({ text: parsed.text, notes: parsed.notes }, id);
  if (!saved.ok) return { status: "error", message: saved.message };
  changed();
  return { status: "success", message: id ? "Frase guardada." : "Frase agregada." };
}

export async function deleteLogbookPhraseAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await phraseSession();
  if ("status" in session) return session;
  const deleted = await deleteLogbookPhrase(field(formData, "id"));
  if (!deleted.ok) return { status: "error", message: deleted.message };
  changed();
  return { status: "success", message: "Frase borrada." };
}
