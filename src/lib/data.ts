import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { activeSite, activeSiteId } from "@/sites";
import { validateReservation, type ReservationError, type ReservationRequest } from "@/lib/parking";
import type { CommunityDirectory, ParkingReservation, Resident, Unit } from "@/types/content";
import { resolveToggles } from "@/lib/features";
import type { FeatureKey, ModuleKey, ToggleKey } from "@/types/site";

/**
 * Capa de acceso a datos: única puerta a viviendas, residentes y reservas.
 *
 * ! Hoy guarda todo en memoria (modo demo): se pierde al reiniciar el servidor y no se comparte
 * ! entre instancias. Para producción, reescribir el cuerpo de estas funciones contra la base de
 * ! datos manteniendo sus firmas; la UI y las reglas (lib/parking.ts) no cambian.
 */

type Store = {
  reservations: ParkingReservation[];
  /** Módulos y secciones apagados desde la app. Lo que no aparece, sigue encendido. */
  disabledToggles: ToggleKey[];
};

// * En globalThis para sobrevivir a la recarga de módulos de `next dev`.
const globalStore = globalThis as typeof globalThis & { __vecindappStore?: Store };
const store: Store = (globalStore.__vecindappStore ??= { reservations: [], disabledToggles: [] });

const { config, demo } = activeSite;

export async function getUnits(): Promise<Unit[]> {
  return demo.units;
}

export async function getUnit(id: string): Promise<Unit | undefined> {
  return demo.units.find((unit) => unit.id === id);
}

export async function getResidents(): Promise<Resident[]> {
  return demo.residents;
}

/** Residente de una vivienda (en el modo demo hay uno por vivienda). */
export async function getResidentByUnit(unitId: string): Promise<Resident | undefined> {
  return demo.residents.find((resident) => resident.unitId === unitId);
}

/** Modo demo: usuario de personal (sin vivienda) con ese perfil. */
export async function getStaffMember(role: Resident["role"]): Promise<Resident | undefined> {
  return demo.residents.find((resident) => resident.role === role && !resident.unitId);
}

export async function getDefaultResident(): Promise<Resident> {
  return demo.residents[0];
}

/** Reservas que terminan después de `from` (en curso y futuras), sin las canceladas. */
export async function getParkingReservations(options: { from: Date; unitId?: string }): Promise<ParkingReservation[]> {
  return store.reservations
    .filter(
      (r) =>
        !r.cancelledAt &&
        new Date(r.endsAt) > options.from &&
        (options.unitId === undefined || r.unitId === options.unitId),
    )
    .toSorted((a, b) => a.startsAt.localeCompare(b.startsAt));
}

export type ReserveResult = { ok: true; reservation: ParkingReservation } | { ok: false; error: ReservationError };

/**
 * Valida y guarda una reserva. Validar e insertar van juntos para que dos vecinos no tomen el
 * mismo estacionamiento a la vez (en la base de datos lo asegurará una restricción de exclusión).
 */
export async function reserveParkingSpot(
  request: ReservationRequest & { residentId: string },
  now: Date,
): Promise<ReserveResult> {
  const error = validateReservation(request, {
    now,
    spots: config.parking.spots,
    rules: config.parking.rules,
    reservations: store.reservations,
  });
  if (error) return { ok: false, error };

  const reservation: ParkingReservation = {
    id: crypto.randomUUID(),
    spotId: request.spotId,
    unitId: request.unitId,
    residentId: request.residentId,
    startsAt: request.startsAt.toISOString(),
    endsAt: request.endsAt.toISOString(),
    createdAt: now.toISOString(),
  };
  store.reservations.push(reservation);
  return { ok: true, reservation };
}

/**
 * Cancela una reserva de la vivienda. Si aún no empieza se anula; si está en curso, se libera
 * desde ahora (queda en el historial con su hora real de término). Devuelve false si no es suya.
 */
export async function cancelParkingReservation(id: string, unitId: string, now: Date): Promise<boolean> {
  const reservation = store.reservations.find((r) => r.id === id);
  if (!reservation || reservation.unitId !== unitId || reservation.cancelledAt) return false;
  if (new Date(reservation.endsAt) <= now) return false;

  if (new Date(reservation.startsAt) > now) reservation.cancelledAt = now.toISOString();
  else reservation.endsAt = now.toISOString();
  return true;
}

/**
 * Módulos encendidos: los contratados en `config.modules` que nadie apagó desde la app.
 * Apagar un módulo lo oculta y bloquea su uso, pero conserva sus datos (ej: reservas).
 */
export async function getEnabledModules(): Promise<Record<ModuleKey, boolean>> {
  return resolveToggles(config, store.disabledToggles).modules;
}

/** Secciones encendidas: contratadas, no apagadas y con su módulo encendido. */
export async function getEnabledFeatures(): Promise<Record<FeatureKey, boolean>> {
  return resolveToggles(config, store.disabledToggles).features;
}

/** Enciende o apaga un módulo o una sección. La clave debe venir validada con `isContractedToggle`. */
export async function setToggleEnabled(key: ToggleKey, enabled: boolean): Promise<void> {
  store.disabledToggles = enabled
    ? store.disabledToggles.filter((k) => k !== key)
    : [...new Set([...store.disabledToggles, key])];
}

/**
 * Directorio de la comunidad: contactos, cuenta para pagos, enlaces e información útil.
 *
 * ! Los datos reales tienen nombres, teléfonos y la cuenta bancaria: no se versionan porque el
 * ! repo es público. Se leen de `private/<SITE_ID>/directory.json` (ignorado por git) si existe;
 * ! si no, se usa el directorio ficticio del modo demo.
 * TODO: leerlo de Supabase (tablas con RLS, editables por comité y administración).
 */
export async function getCommunityDirectory(): Promise<CommunityDirectory> {
  try {
    const file = join(process.cwd(), "private", activeSiteId, "directory.json");
    return JSON.parse(await readFile(file, "utf8")) as CommunityDirectory;
  } catch {
    return demo.directory;
  }
}

/** Solo para tests: vacía el almacenamiento en memoria. */
export function resetStoreForTests() {
  store.reservations = [];
  store.disabledToggles = [];
}
