import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getDefaultResident, getResidentByUnit, getUnit } from "@/lib/data";
import { isRole } from "@/lib/roles";
import type { Resident, Unit } from "@/types/content";

/**
 * Sesión del residente actual.
 *
 * ! Mientras no exista el login, la app funciona en modo demo: no pide credenciales y el
 * ! residente se elige con un selector de vivienda (cookie). Activo siempre en desarrollo; en un
 * ! build de producción solo con DEMO_MODE=true (E2E, vistas previas). Nunca en el sitio real.
 */
export const demoMode = process.env.NODE_ENV !== "production" || process.env.DEMO_MODE === "true";

export const DEMO_UNIT_COOKIE = "demo_unit";
/** Modo demo: perfil con el que se navega (vecino, comité, administración, super administrador). */
export const DEMO_ROLE_COOKIE = "demo_role";

export type Session = { resident: Resident; unit: Unit };

/** Ruta de ingreso. Hoy solo avisa que el acceso no está habilitado; mañana será el login. */
export const LOGIN_PATH = "/ingresar";

export async function getSession(): Promise<Session> {
  // * Leer la cookie primero hace la ruta dinámica: así el build no ejecuta la sesión al prerenderizar.
  const cookieStore = await cookies();
  // TODO: reemplazar por la sesión real (Supabase Auth) cuando se implemente el login.
  if (!demoMode) redirect(LOGIN_PATH);
  const unitId = cookieStore.get(DEMO_UNIT_COOKIE)?.value;
  const resident = (unitId && (await getResidentByUnit(unitId))) || (await getDefaultResident());
  const unit = await getUnit(resident.unitId);
  if (!unit) throw new Error(`La vivienda ${resident.unitId} del residente ${resident.id} no existe.`);
  // * Con el login real el perfil saldrá de la base de datos; en el modo demo se puede simular.
  const demoRole = cookieStore.get(DEMO_ROLE_COOKIE)?.value;
  return { resident: isRole(demoRole) ? { ...resident, role: demoRole } : resident, unit };
}

/** Instante actual de la petición. `connection()` marca el render como dinámico (Cache Components). */
export async function getNow(): Promise<Date> {
  await connection();
  return new Date();
}
