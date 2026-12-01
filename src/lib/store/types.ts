import type { ReservationError, ReservationRequest } from "@/lib/parking";
import type { BusySlot, Member, ParkingReservation, Resident, Unit } from "@/types/content";
import type { ToggleKey } from "@/types/site";

export type ReserveResult = { ok: true; reservation: ParkingReservation } | { ok: false; error: ReservationError };

/**
 * Lo que debe saber hacer cada almacenamiento (memoria del modo demo y Supabase). Solo lo usa
 * `lib/data.ts`, que elige uno según el modo; páginas y Server Actions llaman a `lib/data.ts`.
 */
export type DataStore = {
  getUnits(): Promise<Unit[]>;
  getUnit(id: string): Promise<Unit | undefined>;
  getResidents(): Promise<Resident[]>;
  /** Quién inició sesión. null si nadie (o si su correo ya no está habilitado). */
  getCurrentMember(): Promise<Member | null>;
  getParkingReservations(options: { from: Date; unitId?: string }): Promise<ParkingReservation[]>;
  getBusySlots(from: Date): Promise<BusySlot[]>;
  reserveParkingSpot(request: ReservationRequest & { residentId: string }, now: Date): Promise<ReserveResult>;
  cancelParkingReservation(id: string, unitId: string, now: Date): Promise<boolean>;
  getDisabledToggles(): Promise<readonly string[]>;
  setToggleEnabled(key: ToggleKey, enabled: boolean): Promise<void>;
};
