import { availableSpots, validateReservations, type ReservationError } from "@/lib/parking";
import { permitMessages } from "@/lib/work-permits";
import { createSupabaseClient } from "../server";
import { changeError, fail } from "../errors";
import type { ParkingReservation, WorkPermitSchedule } from "@/types/content";
import type { Database } from "@/types/database";
import type { ChangeResult, ParkingStore } from "@/lib/store/types";
import { config, communityId, iso } from "./shared";

type ReservationRow = Pick<
  Database["public"]["Tables"]["parking_reservations"]["Row"],
  | "id"
  | "spot_id"
  | "unit_id"
  | "person_id"
  | "starts_at"
  | "ends_at"
  | "created_at"
  | "cancelled_at"
  | "counts_toward_limit"
  | "permit_id"
>;

const RESERVATION_COLUMNS =
  "id, spot_id, unit_id, person_id, starts_at, ends_at, created_at, cancelled_at, counts_toward_limit, permit_id";

function toReservation(row: ReservationRow): ParkingReservation {
  return {
    id: row.id,
    spotId: row.spot_id,
    unitId: row.unit_id,
    residentId: row.person_id ?? "",
    startsAt: iso(row.starts_at),
    endsAt: iso(row.ends_at),
    createdAt: iso(row.created_at),
    cancelledAt: row.cancelled_at ? iso(row.cancelled_at) : undefined,
    ...(row.counts_toward_limit ? {} : { countsTowardLimit: false }),
    ...(row.permit_id && { permitId: row.permit_id }),
  };
}

/**
 * Error de un permiso por obra → mensaje. Las funciones de la base ya lo traen en español; 23P01: el estacionamiento
 * ya está reservado en alguno de esos horarios.
 */
function permitError(what: string, error: { code?: string; message: string }): ChangeResult {
  if (error.code === "23P01") return { ok: false, message: permitMessages.taken };
  if (error.code === "23514" && !error.message.includes("violates check")) return { ok: false, message: error.message };
  return changeError(what, error);
}

const rejected: ReservationError = {
  code: "rejected",
  message: "No se pudo reservar: el estacionamiento no está disponible o tu vivienda no puede reservar.",
};

/** Reservas de estacionamientos y permisos por obra. */
export const parkingStore: ParkingStore = {
  async getParkingReservations({ from, unitId }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("parking_reservations")
      .select(RESERVATION_COLUMNS)
      .eq("community_id", communityId)
      .is("cancelled_at", null)
      .gt("ends_at", from.toISOString())
      .order("starts_at");
    if (unitId !== undefined) query = query.eq("unit_id", unitId);
    const { data, error } = await query;
    if (error) fail("leer las reservas", error);
    return data.map(toReservation);
  },

  async getBusySlots(from) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("parking_busy_slots", { p_from: from.toISOString() });
    if (error) fail("leer los horarios ocupados", error);
    return data.map((slot) => ({ spotId: slot.spot_id, startsAt: iso(slot.starts_at), endsAt: iso(slot.ends_at) }));
  },

  async getParkingRules() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .select("parking_max_hours, parking_max_active_per_unit, parking_booking_window_days, parking_slot_minutes")
      .eq("community_id", communityId)
      .single();
    if (error) fail("leer las reglas de reserva", error);
    return {
      maxHours: data.parking_max_hours,
      maxActivePerUnit: data.parking_max_active_per_unit,
      bookingWindowDays: data.parking_booking_window_days,
      slotMinutes: data.parking_slot_minutes,
    };
  },

  async reserveParkingSpots(request, now) {
    /**
     * * Las reglas se validan antes con lo que este vecino puede ver (sus reservas y los horarios ocupados), para
     * * dar el mensaje exacto. La base las vuelve a aplicar en reserve_parking_spots(): por la API no se saltan.
     */
    const [own, busy, rules] = await Promise.all([
      parkingStore.getParkingReservations({ from: now, unitId: request.unitId }),
      parkingStore.getBusySlots(now),
      parkingStore.getParkingRules(),
    ]);
    const others = busy.map((slot) => ({ ...slot, id: "", unitId: "", residentId: "", createdAt: "" }));
    const error = validateReservations(request, {
      now,
      spots: config.parking.spots,
      rules,
      reservations: [...own, ...others],
    });
    if (error) return { ok: false, error };

    const supabase = await createSupabaseClient();
    const { data, error: insertError } = await supabase.rpc("reserve_parking_spots", {
      p_unit_id: request.unitId,
      p_spot_ids: request.spotIds,
      p_starts_at: request.startsAt.toISOString(),
      p_ends_at: request.endsAt.toISOString(),
      p_accepts_accessible: request.acceptsAccessibleTerms ?? false,
    });

    if (insertError) {
      // ! 23P01: otro vecino tomó el mismo horario entre la validación y el insert (restricción de exclusión). La base
      // ! no guardó ninguna; se vuelven a leer los horarios para decir cuál fue.
      if (insertError.code === "23P01") {
        const wanted = config.parking.spots.filter((s) => request.spotIds.includes(s.id));
        const free = availableSpots(wanted, await parkingStore.getBusySlots(now), request.startsAt, request.endsAt);
        const spot = wanted.find((s) => !free.includes(s));
        return {
          ok: false,
          error: {
            code: "spot-taken",
            message: `${spot?.label ?? "Uno de los estacionamientos"} ya está reservado en ese horario.`,
          },
        };
      }
      // * 42501: vivienda ajena. 23514: una regla de la base (el mensaje ya viene en español).
      if (insertError.code === "42501") return { ok: false, error: rejected };
      if (insertError.code === "23514") return { ok: false, error: { code: "rejected", message: insertError.message } };
      fail("guardar la reserva", insertError);
    }
    return { ok: true, reservations: data.map(toReservation) };
  },

  // * La base de datos verifica que la reserva sea de una vivienda de quien cancela y usa su propio "ahora".
  async cancelParkingReservation(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("cancel_parking_reservation", { p_id: id });
    return !error && data === true;
  },

  // * La base verifica el perfil (conserjería, administración o super administrador) y usa su propio "ahora".
  async staffCancelParkingReservation(id) {
    const supabase = await createSupabaseClient();
    const { data: before } = await supabase
      .from("parking_reservations")
      .select(RESERVATION_COLUMNS)
      .eq("id", id)
      .maybeSingle();
    if (!before) return null;
    const { data: done, error } = await supabase.rpc("cancel_parking_reservation", { p_id: id });
    return !error && done === true ? toReservation(before) : null;
  },

  async getWorkPermits({ unitId }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("parking_work_permits")
      .select("id, unit_id, spot_id, plate, description, starts_on, ends_on, schedule, closed_at, close_reason")
      .eq("community_id", communityId)
      .order("starts_on");
    if (unitId !== undefined) query = query.eq("unit_id", unitId);
    const { data, error } = await query;
    if (error) fail("leer los permisos por obra", error);
    return data.map((row) => ({
      id: row.id,
      unitId: row.unit_id,
      spotId: row.spot_id,
      plate: row.plate,
      description: row.description,
      startsOn: row.starts_on,
      endsOn: row.ends_on,
      schedule: row.schedule as WorkPermitSchedule,
      closedAt: row.closed_at ? iso(row.closed_at) : undefined,
      closeReason: row.close_reason ?? undefined,
    }));
  },

  // * Quién, los plazos y los máximos los revisa la base con su propia fecha.
  async createWorkPermit(input) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("create_work_permit", {
      p_unit_id: input.unitId,
      p_spot_id: input.spotId,
      p_plate: input.plate,
      p_description: input.description,
      p_starts_on: input.startsOn,
      p_ends_on: input.endsOn,
      p_schedule: input.schedule,
    });
    return error ? permitError("registrar el permiso", error) : { ok: true };
  },

  async closeWorkPermit(id, reason) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("close_work_permit", { p_id: id, p_reason: reason });
    return error ? permitError("terminar el permiso", error) : { ok: true };
  },

  async extendWorkPermit(id, until) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("extend_work_permit", { p_id: id, p_until: until });
    return error ? permitError("extender el permiso", error) : { ok: true };
  },
};
