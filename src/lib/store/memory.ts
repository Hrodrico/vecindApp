import { activeSite } from "@/sites";
import { validateReservation } from "@/lib/parking";
import type { ParkingReservation, Resident } from "@/types/content";
import type { ToggleKey } from "@/types/site";
import type { DataStore } from "./types";

/**
 * Almacenamiento del modo demo y de los tests: datos ficticios de `demo.ts` y reservas en memoria.
 * ! Se pierde al reiniciar el servidor y no se comparte entre instancias.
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

function current(options: { from: Date; unitId?: string }): ParkingReservation[] {
  return store.reservations
    .filter(
      (r) =>
        !r.cancelledAt &&
        new Date(r.endsAt) > options.from &&
        (options.unitId === undefined || r.unitId === options.unitId),
    )
    .toSorted((a, b) => a.startsAt.localeCompare(b.startsAt));
}

export const memoryStore: DataStore = {
  async getUnits() {
    return demo.units;
  },

  async getUnit(id) {
    return demo.units.find((unit) => unit.id === id);
  },

  async getResidents() {
    return demo.residents;
  },

  // * En el modo demo nadie inicia sesión: el perfil se elige con el panel Demo (ver lib/session.ts).
  async getCurrentMember() {
    return null;
  },

  async getParkingReservations(options) {
    return current(options);
  },

  async getBusySlots(from) {
    return current({ from }).map(({ spotId, startsAt, endsAt }) => ({ spotId, startsAt, endsAt }));
  },

  async reserveParkingSpot(request, now) {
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
  },

  async cancelParkingReservation(id, unitId, now) {
    const reservation = store.reservations.find((r) => r.id === id);
    if (!reservation || reservation.unitId !== unitId || reservation.cancelledAt) return false;
    if (new Date(reservation.endsAt) <= now) return false;

    if (new Date(reservation.startsAt) > now) reservation.cancelledAt = now.toISOString();
    else reservation.endsAt = now.toISOString();
    return true;
  },

  async getDisabledToggles() {
    return store.disabledToggles;
  },

  async setToggleEnabled(key, enabled) {
    store.disabledToggles = enabled
      ? store.disabledToggles.filter((k) => k !== key)
      : [...new Set([...store.disabledToggles, key])];
  },
};

/** Modo demo: residente de una vivienda (hay uno por vivienda). */
export function demoResidentByUnit(unitId: string): Resident | undefined {
  return demo.residents.find((resident) => resident.unitId === unitId);
}

/** Modo demo: usuario de personal (sin vivienda) con ese perfil. */
export function demoStaffMember(role: Resident["role"]): Resident | undefined {
  return demo.residents.find((resident) => resident.role === role && !resident.unitId);
}

export function demoDefaultResident(): Resident {
  return demo.residents[0];
}

/** Solo para tests: vacía el almacenamiento en memoria. */
export function resetMemoryStore() {
  store.reservations = [];
  store.disabledToggles = [];
}
