import { activeSite, activeSiteId } from "@/sites";
import { validateReservation, type ReservationError } from "@/lib/parking";
import { createSupabaseClient } from "@/lib/supabase/server";
import type { ParkingReservation, Resident, Unit, VisitorEntry } from "@/types/content";
import type { Database } from "@/types/database";
import type { DataStore } from "./types";

/**
 * Almacenamiento en Supabase. Cada consulta va con la sesión del usuario, así que RLS decide qué ve:
 * un vecino solo lee las reservas de su vivienda y el personal las de todos. Lo que la app filtra
 * aquí (condominio, vigentes) es para no traer de más, no por seguridad.
 */

const { config } = activeSite;
const communityId = activeSiteId;

type ReservationRow = Pick<
  Database["public"]["Tables"]["parking_reservations"]["Row"],
  "id" | "spot_id" | "unit_id" | "person_id" | "starts_at" | "ends_at" | "created_at" | "cancelled_at"
>;

const RESERVATION_COLUMNS = "id, spot_id, unit_id, person_id, starts_at, ends_at, created_at, cancelled_at";

// * Postgres devuelve "2026-12-01 16:00:00+00"; la app trabaja con ISO en UTC ("…Z").
const iso = (value: string) => new Date(value).toISOString();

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
  };
}

type VisitorRow = Pick<
  Database["public"]["Tables"]["visitor_entries"]["Row"],
  | "id"
  | "unit_id"
  | "kind"
  | "first_name"
  | "last_name"
  | "rut"
  | "phone"
  | "plate"
  | "parking"
  | "spot_id"
  | "reservation_id"
  | "entered_at"
  | "exited_at"
>;

const VISITOR_COLUMNS =
  "id, unit_id, kind, first_name, last_name, rut, phone, plate, parking, spot_id, reservation_id, entered_at, exited_at";

function toVisitorEntry(row: VisitorRow): VisitorEntry {
  return {
    id: row.id,
    unitId: row.unit_id,
    kind: row.kind,
    firstName: row.first_name,
    lastName: row.last_name,
    rut: row.rut,
    phone: row.phone ?? undefined,
    plate: row.plate ?? undefined,
    parking: row.parking,
    spotId: row.spot_id ?? undefined,
    reservationId: row.reservation_id ?? undefined,
    enteredAt: iso(row.entered_at),
    exitedAt: row.exited_at ? iso(row.exited_at) : undefined,
  };
}

const byLabel = (a: Unit, b: Unit) => a.label.localeCompare(b.label, config.locale, { numeric: true });

function fail(what: string, error: { message: string }): never {
  throw new Error(`No se pudo ${what}: ${error.message}`);
}

const rejected: ReservationError = {
  code: "rejected",
  message: "No se pudo reservar: el estacionamiento no está disponible o tu vivienda no puede reservar.",
};

export const supabaseStore: DataStore = {
  async getUnits() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("units").select("id, label").eq("community_id", communityId);
    if (error) fail("leer las viviendas", error);
    return data.toSorted(byLabel);
  },

  async getUnit(id) {
    const supabase = await createSupabaseClient();
    // * Un id que no es uuid (cookie vieja o manipulada) da error: se trata como "no existe".
    const { data } = await supabase.from("units").select("id, label").eq("id", id).maybeSingle();
    return data ?? undefined;
  },

  async getResidents() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("people")
      .select("id, full_name, email, role, unit_members(unit_id)")
      .eq("community_id", communityId);
    if (error) fail("leer los residentes", error);
    return data.map(
      (person): Resident => ({
        id: person.id,
        name: person.full_name,
        email: person.email ?? "",
        unitId: person.unit_members[0]?.unit_id,
        role: person.role,
      }),
    );
  },

  async getCurrentMember() {
    const supabase = await createSupabaseClient();
    // * getClaims() verifica la firma del token; getSession() solo lo lee de la cookie.
    const { data: auth } = await supabase.auth.getClaims();
    const userId = auth?.claims.sub;
    if (!userId) return null;

    const { data: person, error } = await supabase
      .from("people")
      .select("id, full_name, email, role, unit_members(units(id, label))")
      .eq("auth_user_id", userId)
      .eq("active", true)
      .maybeSingle();
    if (error) fail("leer tu perfil", error);
    if (!person) return null;

    const units = person.unit_members.flatMap((member) => (member.units ? [member.units] : [])).toSorted(byLabel);
    return {
      resident: {
        id: person.id,
        name: person.full_name,
        email: person.email ?? "",
        unitId: units[0]?.id,
        role: person.role,
      },
      units,
    };
  },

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

  async reserveParkingSpot(request, now) {
    // * Las reglas se validan con lo que este vecino puede ver: sus reservas y los horarios ocupados.
    const [own, busy] = await Promise.all([
      this.getParkingReservations({ from: now, unitId: request.unitId }),
      this.getBusySlots(now),
    ]);
    const others = busy.map((slot) => ({ ...slot, id: "", unitId: "", residentId: "", createdAt: "" }));
    const error = validateReservation(request, {
      now,
      spots: config.parking.spots,
      rules: config.parking.rules,
      reservations: [...own, ...others],
    });
    if (error) return { ok: false, error };

    const supabase = await createSupabaseClient();
    const { data, error: insertError } = await supabase
      .from("parking_reservations")
      .insert({
        community_id: communityId,
        unit_id: request.unitId,
        person_id: request.residentId,
        spot_id: request.spotId,
        starts_at: request.startsAt.toISOString(),
        ends_at: request.endsAt.toISOString(),
      })
      .select(RESERVATION_COLUMNS)
      .single();

    if (insertError) {
      // ! 23P01: otro vecino tomó el mismo horario entre la validación y el insert (restricción de exclusión).
      if (insertError.code === "23P01") {
        const spot = config.parking.spots.find((s) => s.id === request.spotId);
        return {
          ok: false,
          error: { code: "spot-taken", message: `${spot?.label ?? "El estacionamiento"} ya está reservado en ese horario.` },
        };
      }
      // * 42501: RLS lo rechazó (estacionamiento inactivo o vivienda ajena).
      if (insertError.code === "42501") return { ok: false, error: rejected };
      fail("guardar la reserva", insertError);
    }
    return { ok: true, reservation: toReservation(data) };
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
    const { data: before } = await supabase.from("parking_reservations").select(RESERVATION_COLUMNS).eq("id", id).maybeSingle();
    if (!before) return null;
    const { data: done, error } = await supabase.rpc("cancel_parking_reservation", { p_id: id });
    return !error && done === true ? toReservation(before) : null;
  },

  async getVisitorEntries({ unitId, from, open }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("visitor_entries")
      .select(VISITOR_COLUMNS)
      .eq("community_id", communityId)
      .order("entered_at", { ascending: false });
    if (unitId !== undefined) query = query.eq("unit_id", unitId);
    if (from) query = query.gte("entered_at", from.toISOString());
    if (open) query = query.is("exited_at", null);
    const { data, error } = await query;
    if (error) fail("leer las visitas", error);
    return data.map(toVisitorEntry);
  },

  // * La hora de entrada la pone la base (now()): no depende del reloj del servidor de la app.
  async registerVisitorEntry(input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("visitor_entries")
      .insert({
        community_id: communityId,
        unit_id: input.unitId,
        kind: input.kind,
        first_name: input.firstName,
        last_name: input.lastName,
        rut: input.rut,
        phone: input.phone ?? null,
        plate: input.plate ?? null,
        parking: input.parking,
        spot_id: input.spotId ?? null,
        reservation_id: input.reservationId ?? null,
      })
      .select(VISITOR_COLUMNS)
      .single();
    if (error) fail("registrar el ingreso", error);
    return toVisitorEntry(data);
  },

  async registerVisitorExit(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("register_visitor_exit", { p_id: id });
    if (error) fail("registrar la salida", error);
    return data === null ? null : { released: data };
  },

  async getDisabledToggles() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .select("disabled_toggles")
      .eq("community_id", communityId)
      .maybeSingle();
    if (error) fail("leer los módulos encendidos", error);
    return data?.disabled_toggles ?? [];
  },

  async setToggleEnabled(key, enabled) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_toggle_enabled", { p_key: key, p_enabled: enabled });
    if (error) fail("cambiar el módulo", error);
  },
};
