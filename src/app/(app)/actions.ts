"use server";

import { cookies } from "next/headers";
import { refresh, revalidatePath } from "next/cache";
import { site } from "@/lib/site";
import { cancelParkingReservation, getEnabledModules, getUnit, reserveParkingSpot, setToggleEnabled } from "@/lib/data";
import { isContractedToggle } from "@/lib/features";
import { zonedToUtc, formatRange } from "@/lib/datetime";
import { can, isRole } from "@/lib/roles";
import type { ReservationFormState } from "@/components/parking/ReservationForm";
import { DEMO_ROLE_COOKIE, DEMO_UNIT_COOKIE, demoMode, getSession } from "@/lib/session";

const MINUTE = 60_000;

/** Reserva un estacionamiento para la vivienda del residente. Las reglas se validan en el servidor. */
export async function reserveParkingAction(_prev: ReservationFormState, formData: FormData): Promise<ReservationFormState> {
  const { resident, unit } = await getSession();
  if (!unit) return { status: "error", message: "Las reservas son por vivienda y tu perfil no tiene una asignada." };
  if (!(await getEnabledModules()).parking) {
    return { status: "error", message: "Las reservas de estacionamientos están desactivadas por la administración." };
  }
  const now = new Date();

  const date = String(formData.get("date") ?? "");
  const start = String(formData.get("start") ?? "");
  const duration = Number(formData.get("duration"));
  const spotId = String(formData.get("spotId") ?? "");
  const startsAt = zonedToUtc(date, start, site.timeZone);
  if (!startsAt || !Number.isInteger(duration) || duration <= 0 || !spotId) {
    return { status: "error", message: "Revisa el día, la hora, la duración y el estacionamiento." };
  }
  const endsAt = new Date(startsAt.getTime() + duration * MINUTE);

  const result = await reserveParkingSpot(
    {
      spotId,
      unitId: unit.id,
      residentId: resident.id,
      startsAt,
      endsAt,
      acceptsAccessibleTerms: formData.get("acceptsAccessibleTerms") === "on",
    },
    now,
  );
  if (!result.ok) return { status: "error", message: result.error.message };

  refresh();
  const spot = site.parking.spots.find((s) => s.id === spotId);
  return {
    status: "success",
    message: `Reservado: ${spot?.label ?? spotId}, ${formatRange(startsAt, endsAt, now, site.locale, site.timeZone)}.`,
  };
}

/** Cancela (o libera, si está en curso) una reserva de la propia vivienda. */
export async function cancelReservationAction(formData: FormData): Promise<void> {
  const { unit } = await getSession();
  if (!unit) return;
  await cancelParkingReservation(String(formData.get("id") ?? ""), unit.id, new Date());
  refresh();
}

/** Enciende o apaga un módulo o una sección. Solo comité, administración y super administrador. */
export async function setModuleEnabledAction(formData: FormData): Promise<void> {
  const { resident } = await getSession();
  if (!can(resident.role, "modules:manage")) return;
  const key = String(formData.get("key") ?? "");
  if (!isContractedToggle(site, key)) return;
  await setToggleEnabled(key, formData.get("enabled") === "true");
  // * refresh() no basta: el cambio afecta al layout (la navegación), no solo a la página actual.
  revalidatePath("/", "layout");
}

/** Modo demo: cambia la vivienda y el perfil con que se navega, para probar límites y permisos. */
export async function setDemoProfileAction(formData: FormData): Promise<void> {
  if (!demoMode) return;
  const cookieStore = await cookies();
  const options = { httpOnly: true, sameSite: "lax", path: "/" } as const;
  const unitId = String(formData.get("unitId") ?? "");
  if (await getUnit(unitId)) cookieStore.set(DEMO_UNIT_COOKIE, unitId, options);
  const role = String(formData.get("role") ?? "");
  if (isRole(role)) cookieStore.set(DEMO_ROLE_COOKIE, role, options);
  refresh();
}
