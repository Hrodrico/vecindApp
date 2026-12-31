"use server";

import { cookies } from "next/headers";
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { site } from "@/lib/site";
import {
  addPetPhoto,
  answerPetNotice,
  closePetNotice,
  closePetReport,
  createPet,
  deletePetPhoto,
  getOwnPhone,
  getBoothTerm,
  getPet,
  getPetNotices,
  getUnits,
  markPetFound,
  reportLostPet,
  reportPet,
  requestPetRemoval,
  reviewPetRemoval,
  sendPetNotice,
  sendPetReminder,
  setPetActive,
  setPetManaged,
  updatePet,
} from "@/lib/data";
import { boothText } from "@/lib/booth-terms";
import { setFlash } from "@/lib/flash";
import { petHref } from "@/lib/navigation";
import {
  DISMISSED_LOST_PETS_COOKIE,
  nextPetPhotoSlot,
  parseLostNote,
  parsePet,
  petAccess,
  type PetFieldErrors,
  type PetFormFields,
} from "@/lib/pets";
import { isPetNoticeAnswer, parsePetNotice, petNoticeAnswers } from "@/lib/pet-notices";
import { parsePetRemoval, parsePetRemovalReply, petRemovalMode } from "@/lib/pet-removals";
import { parsePetReport, petReminderSpecies } from "@/lib/pet-reports";
import { readPhotoUpload } from "@/lib/photos";
import { can } from "@/lib/roles";
import { getNow, getSession, getVisibleModules, type Session } from "@/lib/session";
import type { ActionResult } from "@/components/ui/action-result";
import { PETS_HREF, petViewer, registrableUnits } from "./view";

/**
 * * Censo de mascotas: las registran y editan los titulares de su vivienda y la administración; las reportan
 * * perdidas también la conserjería. Cada acción vuelve a validar sesión, módulo y permiso (con Supabase, RLS otra vez).
 */

const off = { status: "error", message: "Mascotas está desactivado por la administración." } as const;
const forbidden = { status: "error", message: "No puedes cambiar esta mascota." } as const;
const missing = { status: "error", message: "La mascota ya no existe." } as const;

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "");

async function petsSession(): Promise<Session | null> {
  const [session, modules] = await Promise.all([getSession(), getVisibleModules()]);
  return modules.pets ? session : null;
}

/** La mascota y lo que la sesión puede hacer con ella. */
async function petFor(session: Session, id: string) {
  const pet = await getPet(id);
  return pet ? { pet, access: petAccess(petViewer(session), pet) } : null;
}

function changed(id?: string) {
  revalidatePath(PETS_HREF, "layout");
  revalidatePath("/");
  if (id) revalidatePath(petHref(id));
  refresh();
}

type SaveResult =
  | { status: "success"; message: string; id: string }
  | { status: "error"; message: string; fieldErrors?: PetFieldErrors };

/** Paso 1 de registrar: valida y crea la ficha. Las fotos llegan después, de a una. */
export async function createPetAction(fields: PetFormFields): Promise<SaveResult> {
  const session = await petsSession();
  if (!session) return off;
  const units = registrableUnits(petViewer(session), await getUnits(), can(session.resident, "pets:manage-any"));
  if (!units.length) return { status: "error", message: "Solo los titulares de la vivienda registran mascotas." };
  const parsed = parsePet(fields, { unitIds: units.map((unit) => unit.id), now: await getNow() });
  if (!parsed.ok) return { status: "error", message: parsed.message, fieldErrors: parsed.fieldErrors };
  // * En una casa que no es la suya, la registra como administración: su baja pide autorización.
  const own = session.units.some((unit) => unit.id === parsed.unitId);
  const result = await createPet(parsed.unitId, parsed.input, own ? undefined : session.resident.id);
  if (!result.ok || !result.id)
    return { status: "error", message: result.ok ? "No se pudo registrar." : result.message };
  revalidatePath(PETS_HREF, "layout");
  return { status: "success", message: `${parsed.input.name} quedó en el censo`, id: result.id };
}

/** Editar la ficha (no cambia de vivienda). */
export async function updatePetAction(id: string, fields: PetFormFields): Promise<SaveResult> {
  const session = await petsSession();
  if (!session) return off;
  const found = await petFor(session, id);
  if (!found) return missing;
  if (!found.access.manage || !found.pet.active) return forbidden;
  const parsed = parsePet(
    { ...fields, unitId: found.pet.unitId },
    { unitIds: [found.pet.unitId], now: await getNow() },
  );
  if (!parsed.ok) return { status: "error", message: parsed.message, fieldErrors: parsed.fieldErrors };
  const result = await updatePet(id, parsed.input);
  if (!result.ok) return { status: "error", message: result.message };
  changed(id);
  return { status: "success", message: `Datos de ${parsed.input.name} guardados`, id };
}

/** En la base, cada mascota tiene a lo más 3 posiciones de foto (0 a 2), sea cual sea el máximo del condominio. */
const DB_PHOTO_SLOTS = 3;

/**
 * Una foto ya comprimida; se vuelve a validar (tipo real, dimensiones y peso) y va al primer lugar libre. Con
 * `replace`, reemplaza esa foto: primero se guarda la nueva y después se quita la anterior, así la ficha nunca
 * queda sin foto.
 */
export async function uploadPetPhotoAction(formData: FormData): Promise<ActionResult> {
  const session = await petsSession();
  if (!session) return off;
  const found = await petFor(session, field(formData, "petId"));
  if (!found) return missing;
  if (!found.access.manage) return forbidden;
  const replace = field(formData, "replace");
  if (replace && !found.pet.photos.some((photo) => photo.id === replace)) return missing;
  const slot = replace
    ? nextPetPhotoSlot(found.pet.photos, DB_PHOTO_SLOTS)
    : nextPetPhotoSlot(found.pet.photos, site.pets.maxPhotosPerPet);
  if (slot === undefined)
    return {
      status: "error",
      message: replace
        ? "Quita una foto antes de cambiar esta."
        : `Como máximo ${site.pets.maxPhotosPerPet} fotos por mascota.`,
    };
  const upload = await readPhotoUpload(formData.get("photo"), formData.get("thumb"), site.pets);
  if (!upload.ok) return { status: "error", message: upload.message };
  const result = await addPetPhoto(found.pet.id, { ...upload.photo, sortOrder: slot });
  if (!result.ok) return { status: "error", message: result.message };
  if (replace) await deletePetPhoto(found.pet.id, replace);
  changed(found.pet.id);
  return { status: "success", message: "" };
}

/** Quitar una foto; la última no, porque la ficha siempre lleva una (se agrega otra antes). */
export async function deletePetPhotoAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await petsSession();
  if (!session) return off;
  const found = await petFor(session, field(formData, "petId"));
  if (!found) return missing;
  if (!found.access.manage) return forbidden;
  if (found.pet.photos.length <= 1)
    return { status: "error", message: "La ficha necesita al menos una foto: agrega otra antes de quitar esta." };
  const result = await deletePetPhoto(found.pet.id, field(formData, "photoId"));
  if (!result.ok) return { status: "error", message: result.message };
  changed(found.pet.id);
  return { status: "success", message: "Foto quitada" };
}

/** Perdida: avisa a todo el condominio con la foto y, si quien la reporta vive ahí, su casa y celular. */
export async function reportLostPetAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await petsSession();
  if (!session) return off;
  const found = await petFor(session, field(formData, "petId"));
  if (!found) return missing;
  if (!found.access.report) return forbidden;
  const note = parseLostNote(field(formData, "note"));
  if (!note.ok) return { status: "error", message: note.message };
  const { resident, units } = session;
  // * Antes de guardar: en el modo demo, la ficha leída es la misma que se actualiza.
  const wasLost = Boolean(found.pet.lostAt);
  const result = await reportLostPet(found.pet.id, note.note, {
    personId: resident.id,
    name: resident.name,
    phone: await getOwnPhone(resident.id),
    livesThere: units.some((unit) => unit.id === found.pet.unitId),
  });
  if (!result.ok) return { status: "error", message: result.message };
  changed(found.pet.id);
  return {
    status: "success",
    message: wasLost ? "Aviso actualizado" : `Avisamos a todo el condominio que se perdió ${found.pet.name}`,
  };
}

export async function markPetFoundAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await petsSession();
  if (!session) return off;
  const found = await petFor(session, field(formData, "petId"));
  if (!found) return missing;
  if (!found.access.report) return forbidden;
  const { name } = found.pet;
  const result = await markPetFound(found.pet.id, session.resident.id);
  if (!result.ok) return { status: "error", message: result.message };
  changed(found.pet.id);
  return { status: "success", message: `¡Qué bueno! ${name} quedó como encontrada` };
}

const closedNotice = { status: "error", message: "Este aviso ya se cerró." } as const;

/** Avisar a la casa de una mascota (la caseta, la administración y el comité habilitado): solo le llega a ella. */
export async function sendPetNoticeAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await petsSession();
  if (!session) return off;
  if (!can(session.resident, "pets:report-any")) return forbidden;
  const found = await petFor(session, field(formData, "petId"));
  if (!found || !found.pet.active) return missing;
  const parsed = parsePetNotice(
    { reason: field(formData, "reason"), note: field(formData, "note"), seen: formData.has("seen") },
    found.pet.species,
  );
  if (!parsed.ok) return { status: "error", message: parsed.message };
  const result = await sendPetNotice(found.pet.id, parsed.input, session.resident.id);
  if (!result.ok) return { status: "error", message: result.message };
  // * Era la del aviso de un vecino: se cierra y a él le llega "Ya se avisó a su casa". Si otro ya lo cerró, da igual.
  const reportId = field(formData, "reportId");
  if (reportId && reportId !== "none") await closePetReport(reportId, "notified", session.resident.id);
  changed(found.pet.id);
  return { status: "success", message: `Avisamos a la casa de ${found.pet.name}` };
}

/** El aviso abierto y su mascota, si quien pide la puede ver. */
async function openNotice(session: Session, id: string) {
  const notice = (await getPetNotices({ open: true })).find((item) => item.id === id);
  const found = notice && (await petFor(session, notice.petId));
  return notice && found ? { notice, ...found } : null;
}

/** Responde alguien de la casa: "Voy en camino", listo o "No es la mía". */
export async function answerPetNoticeAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await petsSession();
  if (!session) return off;
  const found = await openNotice(session, field(formData, "id"));
  if (!found) return closedNotice;
  if (!session.units.some((unit) => unit.id === found.pet.unitId)) return forbidden;
  const answer = field(formData, "answer");
  if (!isPetNoticeAnswer(answer) || !petNoticeAnswers(found.notice).includes(answer))
    return { status: "error", message: "Esa respuesta ya no corresponde." };
  const { id, name } = session.resident;
  const result = await answerPetNotice(found.notice.id, answer, { id, name });
  if (!result.ok) return { status: "error", message: result.message };
  changed(found.pet.id);
  return {
    status: "success",
    message: answer === "on-way" ? "Avisamos que vas en camino" : "Gracias por responder",
  };
}

/** Lo cierra el personal (ej: la entregó, o la casa respondió por teléfono). */
export async function closePetNoticeAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await petsSession();
  if (!session) return off;
  if (!can(session.resident, "pets:report-any")) return forbidden;
  const found = await openNotice(session, field(formData, "id"));
  if (!found) return closedNotice;
  const result = await closePetNotice(found.notice.id);
  if (!result.ok) return { status: "error", message: result.message };
  changed(found.pet.id);
  return { status: "success", message: "Aviso cerrado" };
}

/** "Vi una mascota suelta": un residente le avisa a la caseta. Nadie ve quién fue. */
export async function reportPetAction(formData: FormData): Promise<ActionResult> {
  const session = await petsSession();
  if (!session) return off;
  if (!session.unit) return forbidden;
  const parsed = parsePetReport({
    kind: field(formData, "kind"),
    species: field(formData, "species"),
    place: field(formData, "place"),
  });
  if (!parsed.ok) return { status: "error", message: parsed.message };
  const upload = formData.has("photo")
    ? await readPhotoUpload(formData.get("photo"), formData.get("thumb"), site.pets)
    : undefined;
  if (upload && !upload.ok) return { status: "error", message: upload.message };
  const result = await reportPet(parsed.input, upload?.photo, session.resident.id);
  const term = await getBoothTerm();
  if (!result.ok) return { status: "error", message: boothText(result.message, term) };
  changed();
  return { status: "success", message: boothText("La conserjería ya recibió tu aviso", term) };
}

/** El personal cierra el aviso de un vecino porque ya no estaba (si va al libro, lo cierra la novedad). */
export async function closePetReportAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await petsSession();
  if (!session) return off;
  if (!can(session.resident, "pets:report-any")) return forbidden;
  const result = await closePetReport(field(formData, "id"), "gone", session.resident.id);
  if (!result.ok) return { status: "error", message: result.message };
  changed();
  return { status: "success", message: "Aviso cerrado" };
}

/** Recordatorio general a las casas con perros o gatos (solo la administración). */
export async function sendPetReminderAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await petsSession();
  if (!session) return off;
  if (!can(session.resident, "pets:manage-any")) return forbidden;
  const species = petReminderSpecies.find((option) => option.value === field(formData, "species"))?.value;
  if (!species) return { status: "error", message: "Elige a quiénes." };
  const result = await sendPetReminder(species, session.resident.id);
  if (!result.ok) return { status: "error", message: result.message };
  return {
    status: "success",
    message: result.units === 1 ? "Recordatorio enviado a 1 casa" : `Recordatorio enviado a ${result.units} casas`,
  };
}

/** Dar de baja (murió o se fue): sale del censo y se borra pasado su plazo de conservación. */
export async function deactivatePetAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await petsSession();
  if (!session) return off;
  const found = await petFor(session, field(formData, "petId"));
  if (!found) return missing;
  if (petRemovalMode(petViewer(session), found.pet) !== "direct") return forbidden;
  const result = await setPetActive(found.pet.id, false);
  if (!result.ok) return { status: "error", message: result.message };
  changed(found.pet.id);
  await setFlash(`${found.pet.name} salió del censo`);
  redirect(PETS_HREF);
}

/** Un titular le pide a la administración la baja de una mascota que necesita su autorización. */
export async function requestPetRemovalAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await petsSession();
  if (!session) return off;
  const found = await petFor(session, field(formData, "petId"));
  if (!found) return missing;
  if (petRemovalMode(petViewer(session), found.pet) !== "request") return forbidden;
  const parsed = parsePetRemoval({ reason: field(formData, "reason"), note: field(formData, "note") });
  if (!parsed.ok) return { status: "error", message: parsed.message };
  const { id, name } = session.resident;
  const result = await requestPetRemoval(found.pet.id, parsed.input, { id, name });
  if (!result.ok) return { status: "error", message: result.message };
  changed(found.pet.id);
  return { status: "success", message: "Solicitud enviada a la administración" };
}

/** La administración autoriza la baja (sale del censo) o escribe por qué no. */
export async function reviewPetRemovalAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await petsSession();
  if (!session) return off;
  if (!can(session.resident, "pets:manage-any")) return forbidden;
  const approve = field(formData, "approve") === "true";
  const parsed = parsePetRemovalReply({ approve, reply: field(formData, "reply") });
  if (!parsed.ok) return { status: "error", message: parsed.message };
  const result = await reviewPetRemoval(field(formData, "id"), approve, parsed.reply, session.resident.id);
  if (!result.ok) return { status: "error", message: result.message };
  changed(field(formData, "petId"));
  return { status: "success", message: approve ? "Baja autorizada: salió del censo" : "Respuesta enviada a la casa" };
}

/** La administración exige (o deja de exigir) su autorización para la baja. */
export async function setPetManagedAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await petsSession();
  if (!session) return off;
  if (!can(session.resident, "pets:manage-any")) return forbidden;
  const found = await petFor(session, field(formData, "petId"));
  if (!found) return missing;
  const managed = field(formData, "managed") === "true";
  const result = await setPetManaged(found.pet.id, managed, session.resident.id);
  if (!result.ok) return { status: "error", message: result.message };
  changed(found.pet.id);
  return {
    status: "success",
    message: managed ? "La casa ya no puede eliminarla sin pedírtelo" : "La casa puede eliminarla",
  };
}

/** Cada persona oculta el aviso de una mascota perdida en su inicio (se recuerda en este dispositivo). */
export async function dismissLostPetAction(formData: FormData): Promise<void> {
  const id = field(formData, "id");
  if (!/^[\w-]{1,64}$/.test(id)) return;
  const cookieStore = await cookies();
  const current = (cookieStore.get(DISMISSED_LOST_PETS_COOKIE)?.value ?? "").split(",").filter(Boolean);
  // * Solo las últimas: las encontradas ya no se muestran y no hace falta recordarlas.
  const next = [...new Set([...current, id])].slice(-20);
  cookieStore.set(DISMISSED_LOST_PETS_COOKIE, next.join(","), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  refresh();
}
