import { createSupabaseClient } from "../server";
import { fail } from "../errors";
import type { ChangeResult, DowntimeStore } from "@/lib/store/types";
import { communityId } from "./shared";

/** El modo mantención: la base explica cada rechazo (permiso, fechas, ya hay una, ya terminó). */
function downtimeError(what: string, error: { code?: string; message: string }): ChangeResult {
  if (error.code && ["42501", "22023", "23505", "P0002"].includes(error.code))
    return { ok: false, message: error.message };
  fail(what, error);
}

/** Modo mantención. */
export const downtimeStore: DowntimeStore = {
  async getDowntime() {
    const supabase = await createSupabaseClient();
    // * Con una función: la tabla la lee solo el super administrador (tiene la clave del enlace).
    const { data, error } = await supabase.rpc("public_downtime", { p_community: communityId }).maybeSingle();
    if (error) fail("leer el modo mantención", error);
    return data
      ? {
          id: data.id,
          startsAt: data.starts_at,
          endsAt: data.ends_at,
          noticeDays: data.notice_days,
          reason: data.reason,
        }
      : null;
  },

  async getDowntimeAccessKey() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("downtimes")
      .select("access_key")
      .or(`ends_at.is.null,ends_at.gt.${new Date().toISOString()}`)
      .order("starts_at")
      .limit(1)
      .maybeSingle();
    if (error) fail("leer el enlace de acceso", error);
    return data?.access_key ?? null;
  },

  async isDowntimeKeyValid(key) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("downtime_key_valid", { p_community: communityId, p_key: key });
    if (error) fail("revisar el enlace de acceso", error);
    return data === true;
  },

  async scheduleDowntime({ startsAt, endsAt, noticeDays, reason }) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("schedule_downtime", {
      p_starts_at: startsAt,
      p_ends_at: endsAt,
      p_notice_days: noticeDays,
      p_reason: reason ?? "",
    });
    return error ? downtimeError("programar la mantención", error) : { ok: true };
  },

  async startDowntime(reason) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("start_downtime", { p_reason: reason ?? "" });
    return error ? downtimeError("encender el modo mantención", error) : { ok: true };
  },

  async endDowntime() {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("end_downtime");
    return error ? downtimeError("apagar el modo mantención", error) : { ok: true };
  },

  async cancelDowntime() {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("cancel_downtime");
    return error ? downtimeError("cancelar la mantención", error) : { ok: true };
  },
};
