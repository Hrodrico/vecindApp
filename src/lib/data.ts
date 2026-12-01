import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cache } from "react";
import { activeSite, activeSiteId } from "@/sites";
import { demoMode } from "@/lib/demo-mode";
import { resolveToggles } from "@/lib/features";
import type { ReservationRequest } from "@/lib/parking";
import type {
  BusySlot,
  CommunityDirectory,
  Member,
  ParkingReservation,
  Resident,
  Unit,
  VisitorEntry,
  VisitorEntryInput,
} from "@/types/content";
import type { FeatureKey, ModuleKey, ToggleKey } from "@/types/site";
import { memoryStore } from "./store/memory";
import { supabaseStore } from "./store/supabase";
import type { ReserveResult, VisitorEntryQuery } from "./store/types";

/**
 * Capa de acceso a datos: única puerta a viviendas, residentes y reservas.
 *
 * * En modo demo (y en los tests) usa el almacenamiento en memoria; si no, Supabase con la sesión
 * * del usuario, donde RLS decide qué puede ver cada uno. Las firmas son las mismas en ambos casos.
 */
const store = demoMode ? memoryStore : supabaseStore;

export type { ReserveResult, VisitorEntryQuery };

export function getUnits(): Promise<Unit[]> {
  return store.getUnits();
}

export function getUnit(id: string): Promise<Unit | undefined> {
  return store.getUnit(id);
}

/** Residentes y personal del condominio. Con Supabase, solo el personal los ve todos. */
export function getResidents(): Promise<Resident[]> {
  return store.getResidents();
}

/** Quién inició sesión y sus viviendas. Una vez por petición: varias partes de la página lo piden. */
export const getCurrentMember = cache((): Promise<Member | null> => store.getCurrentMember());

/** Reservas que terminan después de `from` (en curso y futuras), sin las canceladas. */
export function getParkingReservations(options: { from: Date; unitId?: string }): Promise<ParkingReservation[]> {
  return store.getParkingReservations(options);
}

/**
 * ! Horarios ocupados de todos los estacionamientos, sin decir de quién son: lo único que un
 * ! vecino puede saber de las reservas de otras viviendas.
 */
export function getBusySlots(from: Date): Promise<BusySlot[]> {
  return store.getBusySlots(from);
}

/**
 * Valida y guarda una reserva. En la base de datos, la restricción de exclusión impide además que
 * dos vecinos tomen el mismo estacionamiento a la vez.
 */
export function reserveParkingSpot(
  request: ReservationRequest & { residentId: string },
  now: Date,
): Promise<ReserveResult> {
  return store.reserveParkingSpot(request, now);
}

/**
 * Cancela una reserva de la vivienda. Si aún no empieza se anula; si está en curso, se libera
 * desde ahora (queda en el historial con su hora real de término). Devuelve false si no es suya.
 */
export function cancelParkingReservation(id: string, unitId: string, now: Date): Promise<boolean> {
  return store.cancelParkingReservation(id, unitId, now);
}

/**
 * Conserjería o administración cancela (si es futura) o libera (si está en curso) la reserva de
 * cualquier vivienda. Devuelve la reserva como era antes, para avisar a quien la hizo; null si no se pudo.
 * ! Quien llama debe validar el permiso `parking:cancel-any`; con Supabase, la base lo vuelve a validar.
 */
export function staffCancelParkingReservation(id: string, now: Date): Promise<ParkingReservation | null> {
  return store.staffCancelParkingReservation(id, now);
}

/** Ingresos de visitas (más recientes primero). Con Supabase, un vecino solo ve los de su vivienda. */
export function getVisitorEntries(options: VisitorEntryQuery): Promise<VisitorEntry[]> {
  return store.getVisitorEntries(options);
}

/** Registra el ingreso de una visita. `reservationId`: la reserva que ocupa, para liberarla al salir. */
export function registerVisitorEntry(
  input: VisitorEntryInput & { reservationId?: string },
  now: Date,
): Promise<VisitorEntry> {
  return store.registerVisitorEntry(input, now);
}

/** Registra la salida y libera la reserva en curso que ocupaba. null si no existe o ya salió. */
export function registerVisitorExit(id: string, now: Date): Promise<{ released: boolean } | null> {
  return store.registerVisitorExit(id, now);
}

/**
 * Módulos encendidos: los contratados en `config.modules` que nadie apagó desde la app.
 * Apagar un módulo lo oculta y bloquea su uso, pero conserva sus datos (ej: reservas).
 */
export async function getEnabledModules(): Promise<Record<ModuleKey, boolean>> {
  return resolveToggles(activeSite.config, await store.getDisabledToggles()).modules;
}

/** Secciones encendidas: contratadas, no apagadas y con su módulo encendido. */
export async function getEnabledFeatures(): Promise<Record<FeatureKey, boolean>> {
  return resolveToggles(activeSite.config, await store.getDisabledToggles()).features;
}

/** Enciende o apaga un módulo o una sección. La clave debe venir validada con `isContractedToggle`. */
export function setToggleEnabled(key: ToggleKey, enabled: boolean): Promise<void> {
  return store.setToggleEnabled(key, enabled);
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
    return activeSite.demo.directory;
  }
}

export { demoDefaultResident, demoResidentByUnit, demoStaffMember } from "./store/memory";
export { resetMemoryStore as resetStoreForTests } from "./store/memory";
