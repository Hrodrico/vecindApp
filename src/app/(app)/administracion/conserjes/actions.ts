"use server";

import { refresh, revalidatePath } from "next/cache";
import {
  createConcierge,
  getConcierges,
  removeConciergePasskey,
  resetConciergePin,
  reviewConcierge,
  setConciergeActive,
  setConciergePhoto,
  getBoothTerm,
  setBoothTerm,
  setWorkInsurance,
  setConciergeSettings,
  updateConcierge,
  type ChangeResult,
} from "@/lib/data";
import {
  canManageConcierges,
  CONCIERGE_SETTINGS_PERMISSION,
  conciergeName,
  isConciergeKind,
  isPinLength,
  parseConcierge,
  parseShifts,
} from "@/lib/concierges";
import { ADMIN_HREF, CONCIERGES_HREF } from "@/lib/navigation";
import { boothText, isBoothTerm } from "@/lib/booth-terms";
import { readPhotoUpload } from "@/lib/photos";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";
import { site } from "@/lib/site";
import type { Concierge } from "@/types/content";
import type { ActionResult } from "@/components/ui/action-result";
import type { ConciergeFormState } from "@/components/concierge/types";

/**
 * * Gestión de conserjes: la administración y el super administrador; el comité, si lo habilitan. Cada acción
 * * vuelve a revisar el permiso; con Supabase, la base lo exige otra vez (can_manage_concierges()).
 */

/** Un error con el nombre del condominio (conserje o guardia). */
async function failure(message: string): Promise<{ status: "error"; message: string }> {
  return { status: "error", message: boothText(message, await getBoothTerm()) };
}

const forbidden = () => failure("No tienes permiso para gestionar a los conserjes.");
const gone = () => failure("Ese conserje ya no existe. Recarga la página.");

async function allowed(): Promise<boolean> {
  const { resident } = await getSession();
  return canManageConcierges(resident);
}

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "");

async function findConcierge(id: string): Promise<Concierge | undefined> {
  return (await getConcierges()).find((concierge) => concierge.id === id);
}

function done(result: ChangeResult, message: string): ActionResult {
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath(CONCIERGES_HREF);
  // * Administración muestra cuántos reemplazos esperan respuesta.
  revalidatePath(ADMIN_HREF);
  refresh();
  return { status: "success", message };
}

/** Agrega un conserje (`intent=create`) o corrige su RUT y nombre (`intent=update`, con `id`). */
export async function saveConciergeAction(_prev: ConciergeFormState, formData: FormData): Promise<ConciergeFormState> {
  if (!(await allowed())) return forbidden();
  const parsed = parseConcierge({
    rut: field(formData, "rut"),
    firstName: field(formData, "firstName"),
    lastName: field(formData, "lastName"),
  });
  if (!parsed.ok) return { status: "error", message: parsed.message, fieldErrors: parsed.fieldErrors };
  const kind = field(formData, "kind");
  if (!isConciergeKind(kind)) return { status: "error", message: "Elige si es titular o reemplazo." };
  const name = conciergeName(parsed.input);
  if (field(formData, "intent") === "create")
    return done(await createConcierge(parsed.input, kind), `${name} quedó en la lista de la caseta.`);
  const concierge = await findConcierge(field(formData, "id"));
  if (!concierge) return gone();
  return done(await updateConcierge(concierge.id, parsed.input, kind), `Datos de ${name} guardados.`);
}

/** Pone o cambia su foto, ya comprimida: se vuelve a validar por su contenido. Sin miniatura: es una sola versión. */
export async function uploadConciergePhotoAction(formData: FormData): Promise<ActionResult> {
  if (!(await allowed())) return forbidden();
  const concierge = await findConcierge(field(formData, "id"));
  if (!concierge) return gone();
  const upload = await readPhotoUpload(formData.get("photo"), null, site.concierges);
  if (!upload.ok) return { status: "error", message: upload.message };
  return done(await setConciergePhoto(concierge.id, upload.photo), `Foto de ${conciergeName(concierge)} guardada.`);
}

export async function removeConciergePhotoAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  if (!(await allowed())) return forbidden();
  const concierge = await findConcierge(field(formData, "id"));
  if (!concierge) return gone();
  return done(await setConciergePhoto(concierge.id), `Foto de ${conciergeName(concierge)} quitada.`);
}

/** Aprueba (`approve=true`) o rechaza un reemplazo pendiente. Rechazado, su turno se cierra. */
export async function reviewConciergeAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  if (!(await allowed())) return forbidden();
  const concierge = await findConcierge(field(formData, "id"));
  if (!concierge) return gone();
  const approve = field(formData, "approve") === "true";
  const name = conciergeName(concierge);
  return done(await reviewConcierge(concierge.id, approve), approve ? `${name} aprobado.` : `${name} rechazado.`);
}

/** Da de baja (`active=false`) o reactiva a un conserje. */
export async function setConciergeActiveAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  if (!(await allowed())) return forbidden();
  const concierge = await findConcierge(field(formData, "id"));
  if (!concierge) return gone();
  const active = field(formData, "active") === "true";
  const name = conciergeName(concierge);
  return done(
    await setConciergeActive(concierge.id, active),
    active ? `${name} está activo de nuevo.` : `${name} quedó dado de baja.`,
  );
}

/** Borra su PIN: el próximo que escriba en la caseta queda como el suyo. */
export async function resetConciergePinAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  if (!(await allowed())) return forbidden();
  const concierge = await findConcierge(field(formData, "id"));
  if (!concierge) return gone();
  return done(await resetConciergePin(concierge.id), `PIN de ${conciergeName(concierge)} restablecido.`);
}

/** Borra su huella (perdió o cambió el celular): vuelve al PIN hasta que registre otra. */
export async function removeConciergePasskeyAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  if (!(await allowed())) return forbidden();
  const concierge = await findConcierge(field(formData, "id"));
  if (!concierge) return gone();
  return done(await removeConciergePasskey(concierge.id), `Huella de ${conciergeName(concierge)} quitada.`);
}

/** Largo del PIN y horarios de cambio de turno: solo la administración y el super administrador. */
export async function setConciergeSettingsAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { resident } = await getSession();
  if (!can(resident, CONCIERGE_SETTINGS_PERMISSION))
    return { status: "error", message: "Solo la administración cambia la configuración del turno." };
  const pinLength = Number(field(formData, "pinLength"));
  if (!isPinLength(pinLength)) return { status: "error", message: "Elige un largo de PIN de la lista." };
  // * Todos los turnos duran lo mismo: se calculan desde la cantidad y la hora del primero.
  const times = parseShifts(field(formData, "shiftCount"), field(formData, "firstShift"));
  if (!times.ok) return { status: "error", message: times.message };
  return done(await setConciergeSettings({ pinLength, shiftTimes: times.times }), "Configuración del turno guardada.");
}

/** Cómo llama el condominio al personal de la caseta: solo la administración y el super administrador. */
export async function setBoothTermAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { resident } = await getSession();
  if (!can(resident, CONCIERGE_SETTINGS_PERMISSION))
    return { status: "error", message: "Solo la administración cambia cómo se llama al personal de la caseta." };
  const term = field(formData, "term");
  if (!isBoothTerm(term)) return { status: "error", message: "Elige conserje o guardia." };
  const result = await setBoothTerm(term);
  if (!result.ok) return { status: "error", message: result.message };
  // * Cambia textos de toda la app, también la navegación y el perfil del header.
  revalidatePath("/", "layout");
  return {
    status: "success",
    message: term === "guard" ? "Listo: la app dice guardia" : "Listo: la app dice conserje",
  };
}

/** La mutual del personal, para la ficha completa. Recibe `name`, `emergency` y `phone`; lo vacío se quita. */
export async function setWorkInsuranceAction(_state: ActionResult, formData: FormData): Promise<ActionResult> {
  const { resident } = await getSession();
  if (!can(resident, CONCIERGE_SETTINGS_PERMISSION)) return forbidden();
  const value = (name: string) => field(formData, name).trim().replace(/\s+/g, " ") || null;
  const insurance = { name: value("name"), emergency: value("emergency"), phone: value("phone") };
  if ((insurance.name?.length ?? 0) > 80) return failure("El nombre de la mutual puede tener hasta 80 caracteres.");
  for (const phone of [insurance.emergency, insurance.phone])
    if (phone && !/^[\d+\s()-]{3,30}$/.test(phone)) return failure("Escribe los teléfonos solo con números.");
  const result = await setWorkInsurance(insurance);
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath(CONCIERGES_HREF);
  return { status: "success", message: "Mutual guardada" };
}
