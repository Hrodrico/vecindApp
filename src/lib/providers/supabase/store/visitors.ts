import { createSupabaseClient } from "../server";
import { changeError, fail } from "../errors";
import type { FrequentVisitor, VisitorEntry, VisitorPass } from "@/types/content";
import type { Database } from "@/types/database";
import { duplicateMessages, type ChangeResult, type VisitorsStore } from "@/lib/store/types";
import { communityId, iso, notAllowed } from "./shared";

type VisitorRow = Pick<
  Database["public"]["Tables"]["visitor_entries"]["Row"],
  | "id"
  | "unit_id"
  | "kind"
  | "unidentified"
  | "description"
  | "first_name"
  | "last_name"
  | "rut"
  | "foreign_id"
  | "phone"
  | "plate"
  | "parking"
  | "spot_id"
  | "reservation_id"
  | "entered_at"
  | "exited_at"
  | "notes"
  | "frequent_visitor_id"
  | "visitor_pass_id"
  | "company"
  | "entry_concierge_id"
  | "exit_concierge_id"
>;

const VISITOR_COLUMNS =
  "id, unit_id, kind, unidentified, description, first_name, last_name, rut, foreign_id, phone, plate, parking, spot_id, reservation_id, entered_at, exited_at, notes, frequent_visitor_id, visitor_pass_id, company, entry_concierge_id, exit_concierge_id";

function toVisitorEntry(row: VisitorRow): VisitorEntry {
  return {
    id: row.id,
    unitId: row.unit_id,
    kind: row.kind,
    ...(row.unidentified && { unidentified: true }),
    firstName: row.first_name ?? undefined,
    lastName: row.last_name ?? undefined,
    description: row.description ?? undefined,
    rut: row.rut ?? undefined,
    foreignId: row.foreign_id ?? undefined,
    phone: row.phone ?? undefined,
    plate: row.plate ?? undefined,
    parking: row.parking,
    spotId: row.spot_id ?? undefined,
    reservationId: row.reservation_id ?? undefined,
    enteredAt: iso(row.entered_at),
    exitedAt: row.exited_at ? iso(row.exited_at) : undefined,
    notes: row.notes ?? undefined,
    frequentVisitorId: row.frequent_visitor_id ?? undefined,
    visitorPassId: row.visitor_pass_id ?? undefined,
    company: row.company ?? undefined,
    entryConciergeId: row.entry_concierge_id ?? undefined,
    exitConciergeId: row.exit_concierge_id ?? undefined,
  };
}

const PASS_COLUMNS =
  "id, unit_id, authorized_by, visit_on, first_name, last_name, rut, foreign_id, company, plate, extra_plates, phone, skip_call, used_at, cancelled_at";

type PassRow = Omit<
  Database["public"]["Tables"]["visitor_passes"]["Row"],
  "community_id" | "created_at" | "created_by" | "moved_at" | "updated_at" | "updated_by"
>;

function toVisitorPass(row: PassRow): VisitorPass {
  return {
    id: row.id,
    unitId: row.unit_id,
    authorizedBy: row.authorized_by ?? undefined,
    visitOn: row.visit_on,
    firstName: row.first_name,
    lastName: row.last_name,
    rut: row.rut ?? undefined,
    foreignId: row.foreign_id ?? undefined,
    company: row.company ?? undefined,
    plate: row.plate ?? undefined,
    ...(row.company && { extraPlates: row.extra_plates }),
    phone: row.phone ?? undefined,
    skipCall: row.skip_call,
    usedAt: row.used_at ? iso(row.used_at) : undefined,
    cancelledAt: row.cancelled_at ? iso(row.cancelled_at) : undefined,
  };
}

const FREQUENT_COLUMNS =
  "id, unit_id, first_name, last_name, rut, foreign_id, relation, status, requested_by, created_at, reviewed_at, review_note, frequent_visitor_plates (id, plate, approved)";

type FrequentRow = Database["public"]["Tables"]["frequent_visitors"]["Row"] & {
  frequent_visitor_plates: { id: string; plate: string; approved: boolean }[];
};

function toFrequentVisitor(
  row: Pick<
    FrequentRow,
    | "id"
    | "unit_id"
    | "first_name"
    | "last_name"
    | "rut"
    | "foreign_id"
    | "relation"
    | "status"
    | "requested_by"
    | "created_at"
    | "reviewed_at"
    | "review_note"
    | "frequent_visitor_plates"
  >,
): FrequentVisitor {
  return {
    id: row.id,
    unitId: row.unit_id,
    firstName: row.first_name,
    lastName: row.last_name,
    rut: row.rut ?? undefined,
    foreignId: row.foreign_id ?? undefined,
    relation: row.relation ?? undefined,
    status: row.status,
    plates: row.frequent_visitor_plates
      .map(({ id, plate, approved }) => ({ id, plate, approved }))
      .toSorted((a, b) => a.plate.localeCompare(b.plate)),
    requestedBy: row.requested_by ?? undefined,
    createdAt: iso(row.created_at),
    reviewedAt: row.reviewed_at ? iso(row.reviewed_at) : undefined,
    reviewNote: row.review_note ?? undefined,
  };
}

/**
 * Error de un cambio en el libro de visitas frecuentes o en el acceso previo → mensaje. Las funciones de la base ya traen el
 * mensaje en español (quién pide, límite, ya no existe); los de RLS y los repetidos, no.
 */
export function frequentError(what: string, error: { code?: string; message: string }): ChangeResult {
  if (error.code === "23505")
    return {
      ok: false,
      message: error.message.includes("plates")
        ? "Esa patente ya está en la visita frecuente."
        : error.message.includes("visitor_passes")
          ? duplicateMessages.visitorPass
          : duplicateMessages.frequentVisitor,
    };
  if ((error.code === "42501" || error.code === "23514") && !/row-level security|violates check/.test(error.message))
    return { ok: false, message: error.message };
  return changeError(what, error);
}

/** Registro de visitas, acceso previo y visitas frecuentes. */
export const visitorsStore: VisitorsStore = {
  async getUnitVisitorEntries(unitId, from) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("unit_visitor_entries", {
      p_unit_id: unitId,
      p_from: from.toISOString(),
    });
    if (error) fail("leer las visitas de la vivienda", error);
    return data.map((row) =>
      toVisitorEntry({
        ...row,
        rut: null,
        foreign_id: null,
        phone: null,
        notes: null,
        entry_concierge_id: null,
        exit_concierge_id: null,
      }),
    );
  },

  async getVisitorEntries({ unitId, from, to, open, limit }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("visitor_entries")
      .select(VISITOR_COLUMNS)
      .eq("community_id", communityId)
      .order("entered_at", { ascending: false });
    if (unitId !== undefined) query = query.eq("unit_id", unitId);
    if (from) query = query.gte("entered_at", from.toISOString());
    if (to) query = query.lt("entered_at", to.toISOString());
    if (open) query = query.is("exited_at", null);
    if (limit) query = query.limit(limit);
    const { data, error } = await query;
    if (error) fail("leer las visitas", error);
    return data.map(toVisitorEntry);
  },

  async getVisitorPasses({ id, unitId, from, to }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("visitor_passes")
      .select(PASS_COLUMNS)
      .eq("community_id", communityId)
      .order("visit_on")
      .order("first_name");
    if (id !== undefined) query = query.eq("id", id);
    if (unitId !== undefined) query = query.eq("unit_id", unitId);
    if (from !== undefined) query = query.gte("visit_on", from);
    if (to !== undefined) query = query.lte("visit_on", to);
    const { data, error } = await query;
    if (error) fail("leer las visitas autorizadas", error);
    return data.map(toVisitorPass);
  },

  // * Quién autoriza, el día y el máximo los revisa la base (create_visitor_pass), con su propia fecha.
  async createVisitorPass(input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("create_visitor_pass", {
      p_unit_id: input.unitId,
      p_visit_on: input.visitOn,
      p_first_name: input.firstName,
      p_last_name: input.lastName,
      p_rut: input.rut ?? "",
      p_foreign_id: input.foreignId ?? "",
      p_plate: input.plate ?? "",
      p_skip_call: input.skipCall,
      p_phone: input.phone ?? "",
      p_company: input.company ?? "",
      p_extra_plates: input.extraPlates ?? [],
    });
    return error ? frequentError("autorizar la visita", error) : { ok: true, id: data };
  },

  async cancelVisitorPass(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("cancel_visitor_pass", { p_id: id });
    return error ? frequentError("anular la autorización", error) : { ok: true };
  },

  async getFrequentVisitors({ unitId, statuses }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("frequent_visitors")
      .select(FREQUENT_COLUMNS)
      .eq("community_id", communityId)
      .in("status", statuses)
      .order("first_name")
      .order("last_name");
    if (unitId !== undefined) query = query.eq("unit_id", unitId);
    const { data, error } = await query;
    if (error) fail("leer las visitas frecuentes", error);
    return data.map(toFrequentVisitor);
  },

  // * Quién pide, el límite y si queda pendiente o aprobada lo decide la base (request_frequent_visitor).
  async requestFrequentVisitor(input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("request_frequent_visitor", {
      p_unit_id: input.unitId,
      p_first_name: input.firstName,
      p_last_name: input.lastName,
      p_rut: input.rut ?? "",
      p_foreign_id: input.foreignId ?? "",
      p_relation: input.relation,
      p_plates: input.plates,
    });
    return error ? frequentError("agregar la visita frecuente", error) : { ok: true, id: data };
  },

  async addFrequentVisitorPlate(id, plate) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("add_frequent_visitor_plate", { p_id: id, p_plate: plate });
    return error ? frequentError("agregar la patente", error) : { ok: true };
  },

  async removeFrequentVisitorPlate(plateId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("remove_frequent_visitor_plate", { p_plate_id: plateId });
    return error ? frequentError("quitar la patente", error) : { ok: true };
  },

  async removeFrequentVisitor(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("remove_frequent_visitor", { p_id: id });
    return error ? frequentError("dar de baja la visita frecuente", error) : { ok: true };
  },

  async reviewFrequentVisitor(id, approve, note) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("review_frequent_visitor", {
      p_id: id,
      p_approve: approve,
      p_note: note ?? "",
    });
    return error ? frequentError("revisar la visita frecuente", error) : { ok: true };
  },

  async getFrequentVisitorLimit() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .select("frequent_visitors_per_unit")
      .eq("community_id", communityId)
      .maybeSingle();
    if (error) fail("leer el límite de visitas frecuentes", error);
    return data?.frequent_visitors_per_unit ?? 10;
  },

  async setFrequentVisitorLimit(limit) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .update({ frequent_visitors_per_unit: limit })
      .eq("community_id", communityId)
      .select("community_id");
    if (error) return changeError("cambiar el límite de visitas frecuentes", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async findLastVisitor({ plate, rut, foreignId }) {
    if (!plate && !rut && !foreignId) return null;
    const supabase = await createSupabaseClient();
    // * Un ingreso sin identificar no tiene datos que completar.
    let query = supabase
      .from("visitor_entries")
      .select(VISITOR_COLUMNS)
      .eq("community_id", communityId)
      .eq("unidentified", false);
    if (plate) query = query.eq("plate", plate);
    else if (rut) query = query.eq("rut", rut);
    else query = query.eq("foreign_id", foreignId ?? "");
    const { data } = await query.order("entered_at", { ascending: false }).limit(1).maybeSingle();
    return data ? toVisitorEntry(data) : null;
  },

  async createVisitorOccupancy({ unitId, spotId, personId, startsAt, endsAt, countsTowardLimit }) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("parking_reservations")
      .insert({
        community_id: communityId,
        unit_id: unitId,
        person_id: personId,
        spot_id: spotId,
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
        counts_toward_limit: countsTowardLimit,
      })
      .select("id")
      .single();
    // ! 23P01: alguien reservó ese estacionamiento entre la consulta y el registro.
    if (error?.code === "23P01") return { ok: false, reason: "taken" };
    if (error) fail("registrar la ocupación del estacionamiento", error);
    return { ok: true, reservationId: data.id };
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
        unidentified: input.unidentified ?? false,
        description: input.description ?? null,
        first_name: input.firstName ?? null,
        last_name: input.lastName ?? null,
        rut: input.rut ?? null,
        foreign_id: input.foreignId ?? null,
        phone: input.phone ?? null,
        plate: input.plate ?? null,
        parking: input.parking,
        spot_id: input.spotId ?? null,
        reservation_id: input.reservationId ?? null,
        frequent_visitor_id: input.frequentVisitorId ?? null,
        visitor_pass_id: input.visitorPassId ?? null,
        company: input.company ?? null,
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

  // * La base verifica el perfil y usa su propio "ahora"; la restricción de exclusión evita el choque.
  async extendVisitorStay(id, until, note) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("extend_visitor_stay", {
      p_id: id,
      p_until: until.toISOString(),
      p_note: note,
    });
    if (error?.code === "23P01") return "taken";
    if (error?.code === "22023") return "not-found";
    if (error) fail("extender el plazo de la visita", error);
    return data ? "ok" : "not-found";
  },
};
