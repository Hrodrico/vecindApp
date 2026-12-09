import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import {
  demoDefaultResident,
  demoResidentByUnit,
  demoStaffMember,
  getCurrentMember,
  getUnit,
  isBlocked,
} from "@/lib/data";
import { secondFactorPending } from "@/lib/auth";
import { demoMode } from "@/lib/demo-mode";
import { isRole, isStaff } from "@/lib/roles";
import type { Resident, Unit } from "@/types/content";

export { demoMode };

export const DEMO_UNIT_COOKIE = "demo_unit";
/** Modo demo: perfil con el que se navega (vecino, comité, administración, super administrador). */
export const DEMO_ROLE_COOKIE = "demo_role";
/** Vivienda elegida por quien pertenece a varias (ej: copropietario de dos casas). */
export const ACTIVE_UNIT_COOKIE = "active_unit";

/**
 * `unit`: vivienda con la que se reserva; null para quien no vive en el condominio (conserjería,
 * administración), que no puede reservar. `units`: todas las suyas, para cambiar entre ellas.
 */
export type Session = { resident: Resident; unit: Unit | null; units: Unit[] };

export const LOGIN_PATH = "/ingresar";
/** Paso del código de la app de códigos, después del código del correo. */
export const SECOND_FACTOR_PATH = "/ingresar/codigo-app";

/** Sesión de la petición. Sin sesión (fuera del modo demo) redirige al ingreso. */
export const getSession = cache(async (): Promise<Session> => {
  // * Leer la cookie primero hace la ruta dinámica: así el build no ejecuta la sesión al prerenderizar.
  const cookieStore = await cookies();
  if (demoMode) return demoSession(cookieStore.get(DEMO_UNIT_COOKIE)?.value, cookieStore.get(DEMO_ROLE_COOKIE)?.value);

  const member = await getCurrentMember();
  // * Sin persona: no inició sesión o le falta el código de la app de códigos (la base aún no la reconoce).
  if (!member) redirect((await secondFactorPending()) ? SECOND_FACTOR_PATH : LOGIN_PATH);
  const selected = cookieStore.get(ACTIVE_UNIT_COOKIE)?.value;
  const unit = member.units.find((u) => u.id === selected) ?? member.units[0] ?? null;
  return {
    resident: blockedAs({ ...member.resident, unitId: unit?.id, relation: unit?.relation }),
    unit,
    units: member.units,
  };
});

/** Modo demo: la vivienda y el perfil se eligen en el panel "Demo" del header (cookies). */
async function demoSession(unitId: string | undefined, demoRole: string | undefined): Promise<Session> {
  if (isRole(demoRole) && isStaff(demoRole)) {
    const staff = demoStaffMember(demoRole);
    if (staff) return { resident: staff, unit: null, units: [] };
  }
  const resident = (unitId && demoResidentByUnit(unitId)) || demoDefaultResident();
  const unit = resident.unitId ? await getUnit(resident.unitId) : undefined;
  if (resident.unitId && !unit)
    throw new Error(`La vivienda ${resident.unitId} del residente ${resident.id} no existe.`);
  const blocked = await isBlocked(resident.id);
  return {
    resident: blockedAs({
      ...resident,
      relation: resident.relation ?? "owner",
      ...(isRole(demoRole) && { role: demoRole }),
      blocked,
    }),
    unit: unit ?? null,
    units: unit ? [unit] : [],
  };
}

/**
 * * Bloqueada por el super administrador: en la app vale como vecina (como has_any_role() en la base), así cada
 * * `can()` le quita la gestión sin revisarlo uno por uno.
 */
function blockedAs(resident: Resident): Resident {
  return resident.blocked ? { ...resident, role: "resident" } : resident;
}

/** Instante actual de la petición. `connection()` marca el render como dinámico (Cache Components). */
export async function getNow(): Promise<Date> {
  await connection();
  return new Date();
}
