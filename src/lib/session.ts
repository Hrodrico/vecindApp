import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import {
  demoDefaultResident,
  demoResidentByUnit,
  demoStaffMember,
  getConciergeShift,
  getCurrentMember,
  getDowntime,
  getEnabledFeatures,
  getEnabledModules,
  getPrivacyNoticeRead,
  getUnit,
  isBlocked,
  isCommitteeResponsible,
} from "@/lib/data";
import { secondFactorPending } from "@/lib/auth";
import { demoMode } from "@/lib/demo-mode";
import { CONCIERGE_SHIFT_SKIP_COOKIE } from "@/lib/concierges";
import { CONCIERGE_SHIFT_HREF } from "@/lib/navigation";
import { DOWNTIME_PATH, isDowntimeActive } from "@/lib/downtime";
import { PRIVACY_NOTICE_PATH, PRIVACY_NOTICE_VERSION, mustReadPrivacyNotice } from "@/lib/privacy";
import { activeSite } from "@/sites";
import { visibleModules } from "@/lib/features";
import { livesInUnit } from "@/lib/residents";
import { committeeFeatures, isRole, isStaff } from "@/lib/roles";
import type { Resident, Unit } from "@/types/content";
import type { ModuleKey } from "@/types/site";

export { demoMode };

export const DEMO_UNIT_COOKIE = "demo_unit";
/** Modo demo: perfil con el que se navega (vecino, comité, administración, super administrador). */
export const DEMO_ROLE_COOKIE = "demo_role";
/** Vivienda elegida por quien pertenece a varias (ej: copropietario de dos casas). */
export const ACTIVE_UNIT_COOKIE = "active_unit";

/**
 * `unit`: vivienda con la que se reserva; null para quien no vive en el condominio (conserjería, administración o el
 * dueño de una casa arrendada), que no puede reservar. `units`: todas donde vive, para cambiar entre ellas.
 */
export type Session = { resident: Resident; unit: Unit | null; units: Unit[] };

export const LOGIN_PATH = "/ingresar";
/** Paso del código de la app de códigos, después del código del correo. */
export const SECOND_FACTOR_PATH = "/ingresar/codigo-app";

/**
 * Sesión de la petición. Sin sesión (fuera del modo demo) redirige al ingreso; con el modo mantención encendido, a
 * la página de mantención, salvo al super administrador; y si aún no leyó el aviso de privacidad vigente, a su
 * resumen. Así lo cumplen todas las páginas y Server Actions.
 */
export const getSession = cache(async (): Promise<Session> => {
  const session = await getSessionForPrivacyNotice();
  if (await privacyNoticePending(session.resident)) redirect(PRIVACY_NOTICE_PATH);
  return session;
});

/** La sesión sin exigir el aviso de privacidad: solo para la pantalla que lo muestra y su acción. */
export const getSessionForPrivacyNotice = cache(async (): Promise<Session> => {
  const session = await loadSession();
  if (
    session.resident.role !== "superadmin" &&
    isDowntimeActive(await getDowntime(), new Date(), activeSite.config.timeZone)
  )
    redirect(DOWNTIME_PATH);
  return session;
});

/**
 * * A dónde entra quien acaba de ingresar: al código de la app de códigos o al aviso de privacidad si le falta, y si no
 * * al inicio. getSession() igual lo exige en cada página, pero desde el inicio se alcanzaban a ver el menú y el
 * * esqueleto antes de saltar al aviso.
 */
export async function pathAfterSignIn(): Promise<string> {
  const member = await getCurrentMember();
  if (member) {
    if (await privacyNoticePending(member.resident)) return PRIVACY_NOTICE_PATH;
    return (await mustStartShift(member.resident)) ? CONCIERGE_SHIFT_HREF : "/";
  }
  return (await secondFactorPending()) ? SECOND_FACTOR_PATH : "/";
}

async function loadSession(): Promise<Session> {
  // * Leer la cookie primero hace la ruta dinámica: así el build no ejecuta la sesión al prerenderizar.
  const cookieStore = await cookies();
  if (demoMode) return demoSession(cookieStore.get(DEMO_UNIT_COOKIE)?.value, cookieStore.get(DEMO_ROLE_COOKIE)?.value);

  const member = await getCurrentMember();
  // * Sin persona: no inició sesión o le falta el código de la app de códigos (la base aún no la reconoce).
  if (!member) redirect((await secondFactorPending()) ? SECOND_FACTOR_PATH : LOGIN_PATH);
  const selected = cookieStore.get(ACTIVE_UNIT_COOKIE)?.value;
  // * El dueño de una casa arrendada no vive ahí: esa casa no es de su sesión (is_unit_member() en la base).
  const units = member.units.filter((u) => !u.relation || livesInUnit(u.relation, Boolean(u.rented)));
  const unit = units.find((u) => u.id === selected) ?? units[0] ?? null;
  return {
    resident: await withCommitteeGrants(
      blockedAs({
        ...member.resident,
        unitId: unit?.id,
        relation: unit?.relation,
        absentOwner: member.units.length > 0 && !unit,
      }),
    ),
    unit,
    units,
  };
}

/** Modo demo: la vivienda y el perfil se eligen en el panel "Demo" del header (cookies). */
async function demoSession(unitId: string | undefined, demoRole: string | undefined): Promise<Session> {
  if (isRole(demoRole) && isStaff(demoRole)) {
    const staff = demoStaffMember(demoRole);
    if (staff)
      return { resident: { ...staff, privacyNoticeRead: await getPrivacyNoticeRead(staff.id) }, unit: null, units: [] };
  }
  const resident = (unitId && demoResidentByUnit(unitId)) || demoDefaultResident();
  const relation = resident.relation ?? "owner";
  const home = resident.unitId ? await getUnit(resident.unitId) : undefined;
  if (resident.unitId && !home)
    throw new Error(`La vivienda ${resident.unitId} del residente ${resident.id} no existe.`);
  const unit = home && livesInUnit(relation, Boolean(home.rented)) ? home : undefined;
  const blocked = await isBlocked(resident.id);
  return {
    resident: await withCommitteeGrants(
      blockedAs({
        ...resident,
        unitId: unit?.id,
        relation: unit && relation,
        absentOwner: Boolean(home) && !unit,
        ...(isRole(demoRole) && { role: demoRole }),
        blocked,
        committeeResponsible: await isCommitteeResponsible(resident.id),
        privacyNoticeRead: await getPrivacyNoticeRead(resident.id),
      }),
    ),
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

/**
 * * Lo que la administración le habilitó al comité vale solo para sus responsables; los demás integrantes usan la app
 * * como vecinos (committee_can() en la base).
 */
async function withCommitteeGrants(resident: Resident): Promise<Resident> {
  if (resident.role !== "committee" || !resident.committeeResponsible) return resident;
  const features = await getEnabledFeatures();
  return { ...resident, committeeGrants: committeeFeatures.filter((key) => features[key]) };
}

/** Instante actual de la petición. `connection()` marca el render como dinámico (Cache Components). */
export async function getNow(): Promise<Date> {
  await connection();
  return new Date();
}

/**
 * Módulos que usa quien inició sesión: los encendidos, salvo el muro y las solicitudes para la caseta, que los ve
 * solo si la administración lo enciende (`visibleModules()`). Navegación, páginas y acciones leen esta y no
 * `getEnabledModules()`, que queda para Administración (el estado de cada interruptor).
 */
export const getVisibleModules = cache(async (): Promise<Record<ModuleKey, boolean>> => {
  const [{ resident }, modules, features] = await Promise.all([
    getSession(),
    getEnabledModules(),
    getEnabledFeatures(),
  ]);
  return visibleModules(resident, { modules, features });
});

/**
 * Si falta leer el aviso de privacidad vigente. La cuenta de la caseta es compartida: ahí lo lee cada conserje, en su
 * primer turno; sin nadie de turno no se pide.
 */
export async function privacyNoticePending(resident: Pick<Resident, "role" | "privacyNoticeRead">): Promise<boolean> {
  if (resident.role !== "concierge") return mustReadPrivacyNotice(resident);
  const shift = await getConciergeShift();
  return shift !== null && shift.privacyNoticeRead !== PRIVACY_NOTICE_VERSION;
}

/** La caseta sin nadie de turno, que no eligió "Seguir sin identificarme": su primera pantalla es el turno. */
export async function mustStartShift({ role }: Pick<Resident, "role">): Promise<boolean> {
  return (
    role === "concierge" &&
    (await getEnabledFeatures()).conciergeShift &&
    !(await cookies()).has(CONCIERGE_SHIFT_SKIP_COOKIE) &&
    !(await getConciergeShift())
  );
}
