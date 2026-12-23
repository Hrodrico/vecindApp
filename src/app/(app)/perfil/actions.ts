"use server";

import { after } from "next/server";
import { refresh, revalidatePath } from "next/cache";
import { site } from "@/lib/site";
import {
  addVehicle,
  deleteVehicle,
  getAdministrationEmails,
  getContactChangeConciergeEmails,
  getEnabledFeatures,
  getOwnPhone,
  getVehicles,
  getOwnDirectorySettings,
  setOwnCommitteeForm,
  setOwnDirectoryPhone,
  setPetNotifications,
  setWallNotifications,
  updateOwnPhone,
} from "@/lib/data";
import { committeePositionLabel, parseCommitteeForm } from "@/lib/committee";
import { sendEmail } from "@/lib/email";
import { plateSchema } from "@/lib/form-schemas";
import { PROFILE_HREF } from "@/lib/navigation";
import { contactChangeEmail, type ContactChangeNotice } from "@/lib/notifications";
import { formatPlate } from "@/lib/plate";
import { isUnitHolder, parseOwnPhone } from "@/lib/residents";
import { can } from "@/lib/roles";
import { getSession, type Session } from "@/lib/session";
import type { ActionResult } from "@/components/ui/action-result";
import type { ResidentFormState } from "@/components/residents/types";
import { NEIGHBORS_HREF } from "../administracion/vecinos/view";
import { PLATES_HREF } from "../administracion/patentes/view";

/**
 * * Mi Perfil: cada persona cambia su celular y los titulares de la vivienda (propietario, cónyuge o
 * * arrendatario) sus patentes. Cada cambio le llega por correo a la administración, que hoy lo recibía
 * * escrito por el vecino, y a conserjería si el condominio encendió "Avisar a conserjería los cambios de
 * * contacto". Con Supabase, la base lo vuelve a exigir.
 */

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "");

/**
 * Aviso en segundo plano (no demora la respuesta) a la administración y, si está encendido, a conserjería.
 * Nadie se avisa a sí mismo: ni la administración ni la cuenta de conserjería de sus propios cambios.
 */
async function notifyChange(session: Session, notice: ContactChangeNotice) {
  const { role } = session.resident;
  const features = await getEnabledFeatures();
  // * La notificación en la app la crea la base y siempre llega; el correo, solo con "Avisos por correo".
  if (!features.emailNotices) return;
  const [admin, concierge] = await Promise.all([
    can(session.resident, "residents:manage") ? [] : getAdministrationEmails(),
    features.contactChangeConcierge && role !== "concierge" ? getContactChangeConciergeEmails() : [],
  ]);
  const to = [...new Set([...admin, ...concierge])];
  if (!to.length) return;
  const content = contactChangeEmail({
    ...notice,
    communityName: site.name,
    personName: session.resident.name,
    unitLabel: session.unit?.label,
  });
  after(async () => {
    await Promise.all(to.map((address) => sendEmail(address, content)));
  });
}

/** El cambio se ve en Mi Perfil y en la mantención de vecinos y patentes de la gestión. */
function changed() {
  revalidatePath(PROFILE_HREF);
  revalidatePath(NEIGHBORS_HREF, "layout");
  revalidatePath(PLATES_HREF);
  refresh();
}

export async function updateOwnPhoneAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const session = await getSession();
  const parsed = parseOwnPhone(field(formData, "phone"));
  if (!parsed.ok) return { status: "error", message: parsed.message };
  if ((await getOwnPhone(session.resident.id)) === parsed.phone)
    return { status: "success", message: `Tu celular sigue siendo ${parsed.phone}` };
  const result = await updateOwnPhone(session.resident.id, parsed.phone);
  if (!result.ok) return { status: "error", message: result.message };
  await notifyChange(session, { kind: "phone", phone: parsed.phone });
  changed();
  return { status: "success", message: `Celular cambiado a ${parsed.phone}` };
}

/** Solo los titulares de la vivienda activa; la vivienda sale de la sesión, no del formulario. */
async function holderUnit(): Promise<{ session: Session; unitId: string } | ResidentFormState> {
  const session = await getSession();
  if (!session.unit) return { status: "error", message: "Tu cuenta no tiene vivienda." };
  if (!isUnitHolder(session.resident.relation))
    return {
      status: "error",
      message: "Las patentes las cambian el propietario, su cónyuge o el arrendatario.",
    };
  return { session, unitId: session.unit.id };
}

export async function addOwnPlateAction(_prev: ResidentFormState, formData: FormData): Promise<ResidentFormState> {
  const holder = await holderUnit();
  if ("status" in holder) return holder;
  const plate = plateSchema(formData.get("foreign") === "on").safeParse(field(formData, "plate"));
  if (!plate.success) return { status: "error", message: plate.error.issues[0]?.message ?? "La patente no es válida." };
  const result = await addVehicle(holder.unitId, plate.data);
  if (!result.ok) return { status: "error", message: result.message };
  const label = formatPlate(plate.data);
  await notifyChange(holder.session, { kind: "plate-added", plate: label });
  changed();
  return { status: "success", message: `Patente ${label} agregada` };
}

export async function deleteOwnPlateAction(_prev: ResidentFormState, formData: FormData): Promise<ResidentFormState> {
  const holder = await holderUnit();
  if ("status" in holder) return holder;
  const vehicle = (await getVehicles()).find(
    (v) => v.id === field(formData, "vehicleId") && v.unitId === holder.unitId,
  );
  if (!vehicle) return { status: "error", message: "La patente ya no existe." };
  const result = await deleteVehicle(vehicle.id);
  if (!result.ok) return { status: "error", message: result.message };
  const label = formatPlate(vehicle.plate);
  await notifyChange(holder.session, { kind: "plate-removed", plate: label });
  changed();
  return { status: "success", message: `Patente ${label} quitada` };
}

/** Avisos de la campana que cada persona puede silenciar (solo los suyos). */
const noticeSettings = {
  "wall-notices": { label: "Publicaciones nuevas del muro", set: setWallNotifications },
  "pet-notices": { label: "Mascotas perdidas", set: setPetNotifications },
} as const;

/** Cada persona silencia o vuelve a recibir los avisos del muro o de mascotas perdidas. */
export async function setNoticeSettingAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { resident } = await getSession();
  const setting = noticeSettings[field(formData, "key") as keyof typeof noticeSettings];
  if (!setting) return { status: "error", message: "Ese aviso no existe." };
  const enabled = formData.get("enabled") === "true";
  const result = await setting.set(resident.id, enabled);
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath(PROFILE_HREF);
  refresh();
  return { status: "success", message: `${setting.label} ${enabled ? "encendidas" : "apagadas"}` };
}

/** Quien es del comité elige cómo aparece su cargo en el directorio ("Presidente", "Presidenta" o el neutro). */
export async function setCommitteeFormAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { resident } = await getSession();
  if (resident.role !== "committee")
    return { status: "error", message: "Solo los integrantes del comité salen en el directorio." };
  const parsed = parseCommitteeForm(String(formData.get("form") ?? ""));
  if (!parsed.ok) return { status: "error", message: "Elige una de las opciones." };
  const { position } = await getOwnDirectorySettings(resident.id);
  const result = await setOwnCommitteeForm(resident.id, parsed.form);
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath("/", "layout");
  refresh();
  const label = committeePositionLabel(position, site.committee.positions, parsed.form ?? undefined);
  return { status: "success", message: label ? `Apareces como ${label}` : "Guardado" };
}

/** Quien es del comité decide si su celular sale en el directorio de Comunidad. */
export async function setDirectoryPhoneAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { resident } = await getSession();
  if (resident.role !== "committee")
    return { status: "error", message: "Solo los integrantes del comité salen en el directorio." };
  const visible = formData.get("enabled") === "true";
  const result = await setOwnDirectoryPhone(resident.id, visible);
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath("/", "layout");
  refresh();
  return {
    status: "success",
    message: visible ? "Tu celular sale en el directorio" : "Tu celular ya no sale en el directorio",
  };
}
