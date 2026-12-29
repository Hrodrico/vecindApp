import { createSupabaseClient } from "../server";
import { changeError, fail, passkeyError } from "../errors";
import type { Concierge, ConciergePasskeyRequestStatus } from "@/types/content";
import { DEFAULT_CONCIERGE_SETTINGS, isPinLength } from "@/lib/concierges";
import { DEFAULT_BOOTH_TERM, isBoothTerm } from "@/lib/booth-terms";
import {
  duplicateMessages,
  type ChangeResult,
  type ConciergeShiftResult,
  type ConciergesStore,
} from "@/lib/store/types";
import { communityId, iso } from "./shared";

/** Lo que responde concierge_passkey_request_status() (jsonb). */
function toPasskeyStatus(data: unknown): ConciergePasskeyRequestStatus {
  const row = (data ?? {}) as Record<string, string | null | undefined>;
  if (row.status === "done" && (row.purpose === "register" || row.purpose === "verify") && row.conciergeId)
    return {
      status: "done",
      purpose: row.purpose,
      shiftId: row.shiftId ?? null,
      conciergeId: row.conciergeId,
      name: row.name ?? "",
    };
  return { status: row.status === "pending" ? "pending" : "expired" };
}

/** Lo que responden start_concierge_shift() y register_concierge_replacement() (jsonb). */
function toShiftResult(data: unknown): ConciergeShiftResult {
  const result = (data ?? {}) as { ok?: boolean; shiftId?: string; name?: string; message?: string };
  if (result.ok && result.shiftId && result.name) return { ok: true, shiftId: result.shiftId, name: result.name };
  return { ok: false, message: result.message ?? "No se pudo empezar el turno." };
}

/** Un RUT repetido en los conserjes no es "una persona" (people): mensaje propio. */
function conciergeError(what: string, error: { code?: string; message: string }): ChangeResult {
  if (error.code === "23505") return { ok: false, message: duplicateMessages.concierge };
  return changeError(what, error);
}

/** Conserje de turno y huella. */
export const conciergesStore: ConciergesStore = {
  async getConciergeRoster() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("concierge_roster");
    if (error) fail("leer la lista de conserjes", error);
    return data.map((row) => ({
      id: row.id,
      name: row.name,
      pending: row.pending,
      hasPin: row.has_pin,
      lockedUntil: row.locked_until ? iso(row.locked_until) : null,
      hasPasskey: row.has_passkey,
      privacyNoticeRead: row.privacy_version,
    }));
  },

  async getConciergeShift() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("current_concierge_shift");
    if (error) fail("leer el turno", error);
    const [row] = data;
    return row
      ? {
          id: row.id,
          conciergeId: row.concierge_id,
          name: row.name,
          pending: row.pending,
          endsAt: iso(row.ends_at),
          privacyNoticeRead: row.privacy_version,
        }
      : null;
  },

  async startConciergeShift(conciergeId, pin) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("start_concierge_shift", { p_concierge_id: conciergeId, p_pin: pin });
    if (error) return changeError("empezar el turno", error) as { ok: false; message: string };
    return toShiftResult(data);
  },

  async registerConciergeReplacement(input, pin) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("register_concierge_replacement", {
      p_rut: input.rut,
      p_first_name: input.firstName,
      p_last_name: input.lastName,
      p_pin: pin,
    });
    if (error) return conciergeError("registrarte", error) as { ok: false; message: string };
    return toShiftResult(data);
  },

  async endConciergeShift() {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("end_concierge_shift");
    if (error) fail("terminar el turno", error);
  },

  async getConciergeNames() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("concierge_names");
    if (error) fail("leer los nombres de los conserjes", error);
    return Object.fromEntries(data.map((row) => [row.id, row.name]));
  },

  async getConcierges() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("list_concierges");
    if (error) fail("leer los conserjes", error);
    return data.map((row) => ({
      id: row.id,
      rut: row.rut,
      firstName: row.first_name,
      lastName: row.last_name,
      status: row.status as Concierge["status"],
      hasPin: row.has_pin,
      lockedUntil: row.locked_until ? iso(row.locked_until) : null,
      createdAt: iso(row.created_at),
      hasPasskey: row.has_passkey,
    }));
  },

  async createConcierge(input) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("create_concierge", {
      p_rut: input.rut,
      p_first_name: input.firstName,
      p_last_name: input.lastName,
    });
    return error ? conciergeError("agregar al conserje", error) : { ok: true };
  },

  async updateConcierge(id, input) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("update_concierge", {
      p_id: id,
      p_rut: input.rut,
      p_first_name: input.firstName,
      p_last_name: input.lastName,
    });
    return error ? conciergeError("editar al conserje", error) : { ok: true };
  },

  async reviewConcierge(id, approve) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("review_concierge", { p_id: id, p_approved: approve });
    return error ? conciergeError("revisar el reemplazo", error) : { ok: true };
  },

  async setConciergeActive(id, active) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_concierge_active", { p_id: id, p_active: active });
    return error ? conciergeError(active ? "reactivar al conserje" : "dar de baja al conserje", error) : { ok: true };
  },

  async resetConciergePin(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("reset_concierge_pin", { p_id: id });
    return error ? conciergeError("restablecer el PIN", error) : { ok: true };
  },

  async getConciergeSettings() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .select("concierge_pin_length, concierge_shift_times")
      .eq("community_id", communityId)
      .maybeSingle();
    if (error) fail("leer la configuración del turno", error);
    if (!data) return DEFAULT_CONCIERGE_SETTINGS;
    return {
      pinLength: isPinLength(data.concierge_pin_length)
        ? data.concierge_pin_length
        : DEFAULT_CONCIERGE_SETTINGS.pinLength,
      // * Postgres devuelve "08:00:00": la app trabaja con "08:00".
      shiftTimes: data.concierge_shift_times.map((time) => time.slice(0, 5)),
    };
  },

  async setConciergeSettings(settings) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_concierge_settings", {
      p_pin_length: settings.pinLength,
      p_shift_times: settings.shiftTimes,
    });
    return error ? changeError("cambiar la configuración del turno", error) : { ok: true };
  },

  async getBoothTerm() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .select("booth_term")
      .eq("community_id", communityId)
      .maybeSingle();
    if (error) fail("leer el nombre del personal de la caseta", error);
    return isBoothTerm(data?.booth_term) ? data.booth_term : DEFAULT_BOOTH_TERM;
  },

  async setBoothTerm(term) {
    const supabase = await createSupabaseClient();
    // * RLS: solo la administración y el super administrador editan la configuración (si no, 0 filas).
    const { data, error } = await supabase
      .from("community_settings")
      .update({ booth_term: term })
      .eq("community_id", communityId)
      .select("community_id");
    if (error) return changeError("cambiar el nombre del personal de la caseta", error);
    return data?.length ? { ok: true } : { ok: false, message: "No tienes permiso para cambiarlo." };
  },

  async getUnidentifiedConciergeActions(days) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("unidentified_concierge_actions", { p_days: days });
    if (error) fail("contar las acciones sin identificar", error);
    return data ?? 0;
  },

  async createConciergePasskeyRequest(conciergeId, purpose) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("create_concierge_passkey_request", {
      p_concierge_id: conciergeId,
      p_purpose: purpose,
    });
    if (error) return passkeyError("preparar el QR", error) as { ok: false; message: string };
    const result = (data ?? {}) as { ok?: boolean; id?: string; expiresAt?: string; message?: string };
    return result.ok && result.id && result.expiresAt
      ? { ok: true, id: result.id, expiresAt: iso(result.expiresAt) }
      : { ok: false, message: result.message ?? "No pudimos preparar el QR." };
  },

  async getConciergePasskeyRequestStatus(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("concierge_passkey_request_status", { p_id: id });
    if (error) fail("revisar la huella", error);
    return toPasskeyStatus(data);
  },

  async removeConciergePasskey(conciergeId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("remove_concierge_passkey", { p_id: conciergeId });
    return error ? passkeyError("quitar la huella", error) : { ok: true };
  },
};
