import { validateReservations } from "@/lib/parking";
import { permitActive, permitLimit, permitMessages, permitRanges, permitSpots } from "@/lib/work-permits";
import { overstaySlots } from "@/lib/visitors";
import type { ParkingReservation, WorkPermit } from "@/types/content";
import { addDays, localDate } from "@/lib/datetime";
import type { ChangeResult, ParkingStore } from "@/lib/store/types";
import { config, demo } from "./demo-data";
import { store } from "./state";
import { demoActor, notifyPeople, peopleWithRole, residentsOf, unitLabelOf } from "./helpers";

/** Como add_work_permit_slots(): ocupa el estacionamiento o, si choca con otra reserva, no hace nada. */
function addPermitSlots(permit: WorkPermit & { requestedBy: string }, from: string, now: Date): ChangeResult {
  const ranges = permitRanges({ ...permit, startsOn: from }, now, config.timeZone);
  const spots = config.parking.spots.filter((spot) => spot.id === permit.spotId);
  if (!permitSpots(spots, current({ from: now }), ranges).length) return { ok: false, message: permitMessages.taken };
  for (const range of ranges)
    store.reservations.push({
      id: crypto.randomUUID(),
      spotId: permit.spotId,
      unitId: permit.unitId,
      residentId: permit.requestedBy,
      startsAt: range.startsAt.toISOString(),
      endsAt: range.endsAt.toISOString(),
      createdAt: now.toISOString(),
      permitId: permit.id,
    });
  return { ok: true };
}

/** Como release_work_permit_slots(): lo que ya ocupó queda en el historial. */
function closePermit(permit: WorkPermit, reason: string | undefined, now: Date) {
  permit.closedAt = now.toISOString();
  permit.closeReason = reason;
  store.reservations = store.reservations.filter((r) => r.permitId !== permit.id || new Date(r.startsAt) < now);
  for (const r of store.reservations)
    if (r.permitId === permit.id && new Date(r.endsAt) > now) r.endsAt = now.toISOString();
}

/** Como close_work_permits_of() en la base: quien deja la vivienda no sigue estacionando. */
export function closeWorkPermitsOf(personId: string, unitId?: string) {
  const now = new Date();
  for (const permit of store.workPermits)
    if (
      permit.requestedBy === personId &&
      (unitId === undefined || permit.unitId === unitId) &&
      permitActive(permit, localDate(now, config.timeZone))
    )
      closePermit(permit, undefined, now);
}

/** Como clear_owner_household(): las futuras de la casa que se arrienda. Las de un permiso por obra se cierran con él. */
export function cancelUpcomingReservationsOf(unitId: string) {
  const now = new Date();
  for (const reservation of store.reservations)
    if (
      reservation.unitId === unitId &&
      !reservation.cancelledAt &&
      !reservation.permitId &&
      new Date(reservation.startsAt) > now
    )
      reservation.cancelledAt = now.toISOString();
}

/** Como unit_holders() en la base. */
const unitHolders = (unitId: string) => residentsOf([unitId], true).map((p) => p.id);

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

/** Reservas de estacionamientos y permisos por obra. */
export const parkingStore: ParkingStore = {
  async getParkingReservations(options) {
    return current(options);
  },

  // * Como parking_busy_slots(): también las visitas pasadas de plazo que siguen dentro.
  async getBusySlots(from) {
    return [
      ...current({ from }).map(({ spotId, startsAt, endsAt }) => ({ spotId, startsAt, endsAt })),
      ...overstaySlots(store.visitorEntries, store.reservations, from),
    ].toSorted((a, b) => a.startsAt.localeCompare(b.startsAt));
  },

  async getParkingRules() {
    return { ...demo.parkingRules };
  },

  async reserveParkingSpots(request, now) {
    const error = validateReservations(request, {
      now,
      spots: config.parking.spots,
      rules: demo.parkingRules,
      reservations: store.reservations,
    });
    if (error) return { ok: false, error };

    const reservations: ParkingReservation[] = request.spotIds.map((spotId) => ({
      id: crypto.randomUUID(),
      spotId,
      unitId: request.unitId,
      residentId: request.residentId,
      startsAt: request.startsAt.toISOString(),
      endsAt: request.endsAt.toISOString(),
      createdAt: now.toISOString(),
    }));
    store.reservations.push(...reservations);
    return { ok: true, reservations };
  },

  async cancelParkingReservation(id, unitId, now) {
    const reservation = store.reservations.find((r) => r.id === id);
    if (!reservation || reservation.unitId !== unitId || reservation.cancelledAt || reservation.permitId) return false;
    if (new Date(reservation.endsAt) <= now) return false;

    if (new Date(reservation.startsAt) > now) reservation.cancelledAt = now.toISOString();
    else reservation.endsAt = now.toISOString();
    return true;
  },

  async staffCancelParkingReservation(id, now) {
    const reservation = store.reservations.find((r) => r.id === id);
    if (!reservation || reservation.cancelledAt || reservation.permitId || new Date(reservation.endsAt) <= now)
      return null;
    const before = { ...reservation };
    if (new Date(reservation.startsAt) > now) {
      reservation.cancelledAt = now.toISOString();
      const actor = await demoActor();
      notifyPeople(
        [reservation.residentId],
        {
          kind: "reservation-cancelled",
          spotId: reservation.spotId,
          startsAt: reservation.startsAt,
          endsAt: reservation.endsAt,
        },
        actor?.id,
      );
    } else reservation.endsAt = now.toISOString();
    return before;
  },

  async getWorkPermits({ unitId }) {
    return store.workPermits
      .filter((permit) => unitId === undefined || permit.unitId === unitId)
      .map((permit) => ({ ...permit }))
      .toSorted((a, b) => a.startsOn.localeCompare(b.startsOn));
  },

  async createWorkPermit(input, actor, now) {
    const today = localDate(now, config.timeZone);
    const limit = permitLimit(input, store.workPermits, { ...actor, today, timeZone: config.timeZone });
    if (limit) return { ok: false, message: limit };
    const permit = { ...input, id: crypto.randomUUID(), requestedBy: actor.personId };
    const added = addPermitSlots(permit, permit.startsOn, now);
    if (!added.ok) return added;
    store.workPermits.push(permit);
    notifyPeople(
      actor.isHolder ? peopleWithRole("admin") : unitHolders(input.unitId),
      {
        kind: actor.isHolder ? "work-permit-requested" : "work-permit-granted",
        unitLabel: unitLabelOf(input.unitId) ?? input.unitId,
        spotId: input.spotId,
        startsOn: input.startsOn,
        endsOn: input.endsOn,
      },
      actor.personId,
    );
    return { ok: true };
  },

  async closeWorkPermit(id, reason, actor, now) {
    const permit = store.workPermits.find((p) => p.id === id);
    if (!permit || !permitActive(permit, localDate(now, config.timeZone)))
      return { ok: false, message: permitMessages.ended };
    closePermit(permit, reason, now);
    if (reason)
      notifyPeople(
        unitHolders(permit.unitId),
        { kind: "work-permit-cancelled", spotId: permit.spotId, reason },
        actor.personId,
      );
    return { ok: true };
  },

  async extendWorkPermit(id, until, actor, now) {
    const permit = store.workPermits.find((p) => p.id === id);
    if (!permit || !permitActive(permit, localDate(now, config.timeZone)))
      return { ok: false, message: permitMessages.ended };
    const added = addPermitSlots({ ...permit, endsOn: until }, addDays(permit.endsOn, 1), now);
    if (!added.ok) return added;
    permit.endsOn = until;
    notifyPeople(
      unitHolders(permit.unitId),
      { kind: "work-permit-extended", spotId: permit.spotId, endsOn: until },
      actor.personId,
    );
    return { ok: true };
  },
};
