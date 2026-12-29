import { addDays, localDate, localTime, zonedToUtc } from "@/lib/datetime";
import type { ParkingReservation } from "@/types/content";
import type { ParkingRules } from "@/types/content";
import type { FeatureKey, ParkingNotice, ParkingSpot } from "@/types/site";

/**
 * Reglas de reserva de estacionamientos. Funciones puras: reciben las reservas y el "ahora"
 * como argumentos, así sirven igual con el almacenamiento demo y con la base de datos.
 */

export type ReservationRequest = {
  spotId: string;
  unitId: string;
  startsAt: Date;
  endsAt: Date;
  /** Aceptó mover el vehículo si llega una persona con discapacidad (solo estacionamientos accesibles). */
  acceptsAccessibleTerms: boolean;
};

export type ReservationErrorCode =
  | "spot-not-found"
  | "invalid-range"
  | "not-aligned"
  | "in-past"
  | "too-long"
  | "too-far"
  | "accessible-terms"
  | "spot-taken"
  | "unit-limit"
  /** Solo en la base de datos: RLS rechazó la reserva (estacionamiento inactivo o vivienda ajena). */
  | "rejected";

export type ReservationError = { code: ReservationErrorCode; message: string };

/** Varios estacionamientos en el mismo horario (ej: tres visitas que llegan juntas). */
export type ReservationsRequest = Omit<ReservationRequest, "spotId"> & { spotIds: string[] };

type Context = {
  now: Date;
  spots: ParkingSpot[];
  rules: ParkingRules;
  /** Reservas existentes (pueden incluir canceladas y terminadas: se filtran aquí). */
  reservations: ParkingReservation[];
};

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Reserva que ocupa el estacionamiento en algún momento desde `now` (en curso o futura). */
export function isCurrent(reservation: Pick<ParkingReservation, "endsAt" | "cancelledAt">, now: Date): boolean {
  return !reservation.cancelledAt && new Date(reservation.endsAt) > now;
}

/** Dos rangos [inicio, fin) se cruzan. Terminar a las 18:00 y empezar a las 18:00 no choca. */
export function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Reservas vigentes de una vivienda que cuentan para el tope `maxActivePerUnit`. La ocupación de un
 * servicio (`countsTowardLimit: false`) no cuenta, y un permiso por obra cuenta como una aunque ocupe varios días.
 */
export function currentForUnit(reservations: ParkingReservation[], unitId: string, now: Date) {
  const permits = new Set<string>();
  return reservations.filter((r) => {
    if (r.unitId !== unitId || r.countsTowardLimit === false || !isCurrent(r, now)) return false;
    if (!r.permitId) return true;
    if (permits.has(r.permitId)) return false;
    permits.add(r.permitId);
    return true;
  });
}

/** Cuántas reservas más puede hacer la vivienda (nunca menos de 0). Un permiso por obra descuenta una. */
export function remainingForUnit(
  reservations: ParkingReservation[],
  unitId: string,
  rules: Pick<ParkingRules, "maxActivePerUnit">,
  now: Date,
): number {
  return Math.max(0, rules.maxActivePerUnit - currentForUnit(reservations, unitId, now).length);
}

/** Estacionamientos que no tienen reservas en el rango pedido. */
export function availableSpots(
  spots: ParkingSpot[],
  reservations: Pick<ParkingReservation, "spotId" | "startsAt" | "endsAt" | "cancelledAt">[],
  start: Date,
  end: Date,
): ParkingSpot[] {
  const taken = new Set(
    reservations
      .filter((r) => !r.cancelledAt && overlaps(start, end, new Date(r.startsAt), new Date(r.endsAt)))
      .map((r) => r.spotId),
  );
  return spots.filter((spot) => !taken.has(spot.id));
}

type Slot = Pick<ParkingReservation, "spotId" | "startsAt" | "endsAt" | "cancelledAt">;

export type SpotStatus<T extends Slot = ParkingReservation> =
  { state: "free"; next?: T } | { state: "occupied"; current: T };

/**
 * Estado de un estacionamiento ahora: ocupado (con su reserva) o libre (con la próxima, si hay).
 * * Sirve con reservas completas (ocupación) o solo con horarios ocupados (vista del vecino).
 */
export function spotStatus<T extends Slot>(spotId: string, reservations: T[], now: Date): SpotStatus<T> {
  const upcoming = reservations
    .filter((r) => r.spotId === spotId && isCurrent(r, now))
    .toSorted((a, b) => a.startsAt.localeCompare(b.startsAt));
  const current = upcoming.find((r) => new Date(r.startsAt) <= now);
  if (current) return { state: "occupied", current };
  return { state: "free", next: upcoming[0] };
}

/** Antes de una reserva, un estacionamiento libre se marca "Se ocupa pronto" (amarillo en el semáforo). */
export const SPOT_SOON_MINUTES = 60;

/** Semáforo de la ocupación: libre, libre con una reserva que empieza dentro de una hora, u ocupado. */
export type SpotLight = "free" | "soon" | "occupied";

export function spotLight(status: SpotStatus<Slot>, now: Date): SpotLight {
  if (status.state === "occupied") return "occupied";
  if (status.next && new Date(status.next.startsAt).getTime() - now.getTime() <= SPOT_SOON_MINUTES * MINUTE) {
    return "soon";
  }
  return "free";
}

/**
 * Momentos futuros en que cambia lo que se ve de estas reservas: cada inicio (pasa a ocupado) y cada término (vuelve
 * a libre) y, con `leadMinutes`, ese tiempo antes de cada inicio (el amarillo del semáforo). Una página abierta toda la
 * tarde (la caseta) se vuelve a leer en esos momentos con `RefreshAt`; sin eso seguiría con la hora en que se cargó.
 */
export function parkingChanges(slots: Slot[], now: Date, leadMinutes = 0): string[] {
  const times = slots
    .filter((slot) => isCurrent(slot, now))
    .flatMap((slot) => {
      const start = new Date(slot.startsAt).getTime();
      return [start - leadMinutes * MINUTE, start, new Date(slot.endsAt).getTime()];
    })
    .filter((time) => time > now.getTime());
  return [...new Set(times)].toSorted((a, b) => a - b).map((time) => new Date(time).toISOString());
}

/**
 * Lo reservado para más tarde hoy: "Hoy: 2 reservados de 14:00 a 19:00" o, con horarios distintos, "Hoy: 3
 * reservados desde las 14:00" (la primera). Anticipa a los vecinos que habrá menos lugares, sin decir quién reservó.
 * undefined si no queda nada por empezar hoy.
 */
export function reservedLaterToday(slots: Slot[], now: Date, timeZone: string): string | undefined {
  const today = localDate(now, timeZone);
  const later = slots
    .filter((slot) => isCurrent(slot, now))
    .map((slot) => ({ spotId: slot.spotId, start: new Date(slot.startsAt), end: new Date(slot.endsAt) }))
    .filter(({ start }) => start > now && localDate(start, timeZone) === today)
    .toSorted((a, b) => a.start.getTime() - b.start.getTime());
  const [first] = later;
  if (!first) return undefined;
  const spots = new Set(later.map((slot) => slot.spotId)).size;
  const sameRange = later.every(
    ({ start, end }) => start.getTime() === first.start.getTime() && end.getTime() === first.end.getTime(),
  );
  const from = localTime(first.start, timeZone);
  const range = sameRange
    ? `de ${from} a ${localTime(first.end, timeZone)}`
    : `desde ${from.startsWith("01") ? "la" : "las"} ${from}`;
  return `Hoy: ${spots} ${spots === 1 ? "reservado" : "reservados"} ${range}`;
}

/** Normas que se muestran antes de reservar: las activas cuya sección, si dependen de una, está encendida. */
export function activeNotices(notices: ParkingNotice[], features: Record<FeatureKey, boolean>): ParkingNotice[] {
  return notices.filter((notice) => notice.enabled && (!notice.feature || features[notice.feature]));
}

/** Valida una reserva contra las reglas del condominio. Devuelve el primer error o null. */
export function validateReservation(request: ReservationRequest, context: Context): ReservationError | null {
  const { now, spots, rules, reservations } = context;
  const { startsAt, endsAt } = request;
  const slot = rules.slotMinutes * MINUTE;

  const spot = spots.find((s) => s.id === request.spotId);
  if (!spot) return { code: "spot-not-found", message: "El estacionamiento no existe." };

  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
    return { code: "invalid-range", message: "La hora de término debe ser posterior a la de inicio." };
  }

  if (startsAt.getTime() % slot !== 0 || endsAt.getTime() % slot !== 0) {
    return { code: "not-aligned", message: `Las reservas van en bloques de ${rules.slotMinutes} minutos.` };
  }

  // * Se puede reservar el bloque en curso (ej: a las 18:10, desde las 18:00).
  if (startsAt.getTime() + slot <= now.getTime()) {
    return { code: "in-past", message: "No se puede reservar en el pasado." };
  }

  if (endsAt.getTime() - startsAt.getTime() > rules.maxHours * 60 * MINUTE) {
    return { code: "too-long", message: `Una reserva dura como máximo ${rules.maxHours} horas.` };
  }

  if (startsAt.getTime() > now.getTime() + rules.bookingWindowDays * DAY) {
    return {
      code: "too-far",
      message: `Se puede reservar con hasta ${rules.bookingWindowDays} días de anticipación.`,
    };
  }

  if (spot.accessible && !request.acceptsAccessibleTerms) {
    return {
      code: "accessible-terms",
      message: "Debes aceptar mover el vehículo si llega una persona con discapacidad.",
    };
  }

  if (availableSpots([spot], reservations, startsAt, endsAt).length === 0) {
    return { code: "spot-taken", message: `${spot.label} ya está reservado en ese horario.` };
  }

  if (currentForUnit(reservations, request.unitId, now).length >= rules.maxActivePerUnit) {
    return {
      code: "unit-limit",
      message: `Tu vivienda ya tiene ${rules.maxActivePerUnit} reservas vigentes, el máximo permitido.`,
    };
  }

  return null;
}

/**
 * Valida varios estacionamientos a la vez: se reservan todos o ninguno. Si no caben todos en el máximo de la
 * vivienda, dice cuántos le quedan. Devuelve el primer error o null.
 */
export function validateReservations(request: ReservationsRequest, context: Context): ReservationError | null {
  const { spotIds, ...shared } = request;
  if (!spotIds.length) return { code: "spot-not-found", message: "Elige al menos un estacionamiento." };
  const remaining = remainingForUnit(context.reservations, request.unitId, context.rules, context.now);
  for (const spotId of spotIds) {
    const error = validateReservation({ ...shared, spotId }, context);
    if (error) return error;
  }
  if (spotIds.length > remaining) {
    return {
      code: "unit-limit",
      message: `Tu vivienda puede tener ${context.rules.maxActivePerUnit} reservas vigentes: ${remaining === 1 ? "te queda 1" : `te quedan ${remaining}`}.`,
    };
  }
  return null;
}

/** Horas de inicio posibles ("HH:mm") de un día local: desde el bloque en curso y dentro de la ventana. */
export function startTimeOptions(date: string, now: Date, rules: ParkingRules, timeZone: string): string[] {
  const slot = rules.slotMinutes * MINUTE;
  const limit = now.getTime() + rules.bookingWindowDays * DAY;
  const options: string[] = [];
  for (let minutes = 0; minutes < 24 * 60; minutes += rules.slotMinutes) {
    const time = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
    const at = zonedToUtc(date, time, timeZone);
    if (!at || at.getTime() + slot <= now.getTime()) continue;
    if (at.getTime() > limit) break;
    options.push(time);
  }
  return options;
}

/** Días locales en que se puede reservar: hoy y los siguientes dentro de la ventana. */
export function bookingDays(now: Date, rules: ParkingRules, timeZone: string): string[] {
  const today = localDate(now, timeZone);
  return Array.from({ length: rules.bookingWindowDays + 1 }, (_, i) => addDays(today, i)).filter(
    (date) => startTimeOptions(date, now, rules, timeZone).length > 0,
  );
}

/** Duraciones posibles en minutos: de un bloque hasta el máximo de horas. */
export function durationOptions(rules: ParkingRules): number[] {
  const count = (rules.maxHours * 60) / rules.slotMinutes;
  return Array.from({ length: Math.floor(count) }, (_, i) => (i + 1) * rules.slotMinutes);
}
