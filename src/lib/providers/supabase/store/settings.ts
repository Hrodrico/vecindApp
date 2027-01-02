import { createSupabaseClient } from "../server";
import { changeError, fail } from "../errors";
import type { AuditAction, AuditEntry } from "@/types/content";
import type { SettingsStore } from "@/lib/store/types";
import { communityId, iso } from "./shared";

/** Módulos encendidos, ingreso seguro, auditoría y espacio en la nube. */
export const settingsStore: SettingsStore = {
  async getLoginPasskeyEnabled() {
    // * Sin sesión: la función solo dice si la passkey está encendida en el condominio.
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("login_passkey_enabled", { p_community_id: communityId });
    if (error) fail("leer las opciones de ingreso", error);
    return data ?? false;
  },

  async getSecureLogins() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("people_with_secure_login");
    if (error) fail("leer el ingreso seguro de las personas", error);
    return Object.fromEntries((data ?? []).map((row) => [row.person_id, { totp: row.totp, passkeys: row.passkeys }]));
  },

  async getSecureLoginUsage() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("secure_login_usage");
    if (error) fail("leer cuántas personas usan el ingreso seguro", error);
    return data?.[0] ?? { totp: 0, passkeys: 0 };
  },

  async resetSecureLogin(personId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("reset_secure_login", { p_person_id: personId });
    // * P0002: ya no tenía nada que restablecer (otra persona lo hizo antes).
    if (error?.code === "P0002") return { ok: false, message: error.message };
    return error ? changeError("restablecer su ingreso", error) : { ok: true };
  },

  async getAuditLog({ actions, tables, page, perPage }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("audit_log")
      .select(
        "id, table_name, record_id, action, actor_person_id, actor_concierge_id, old_data, new_data, created_at",
        {
          count: "exact",
        },
      )
      .eq("community_id", communityId)
      .in("action", actions);
    if (tables?.length) query = query.in("table_name", tables);
    const from = (page - 1) * perPage;
    const { data, error, count } = await query
      .order("created_at", { ascending: false })
      .range(from, from + perPage - 1);
    if (error) fail("leer la auditoría", error);
    return {
      total: count ?? 0,
      entries: data.map((row): AuditEntry => ({
        id: String(row.id),
        table: row.table_name,
        recordId: row.record_id ?? undefined,
        action: row.action as AuditAction,
        actorId: row.actor_person_id ?? undefined,
        actorConciergeId: row.actor_concierge_id ?? undefined,
        oldData: (row.old_data as Record<string, unknown> | null) ?? undefined,
        newData: (row.new_data as Record<string, unknown> | null) ?? undefined,
        createdAt: iso(row.created_at),
      })),
    };
  },

  async getCloudUsage() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("cloud_usage");
    if (error) fail("leer el espacio usado", error);
    const [row] = data ?? [];
    return row
      ? {
          databaseBytes: row.database_bytes,
          wallBytes: row.wall_bytes,
          maintenanceBytes: row.maintenance_bytes,
          petsBytes: row.pets_bytes,
          parcelsBytes: row.parcels_bytes,
          announcementsBytes: row.announcements_bytes,
          logbookBytes: row.logbook_bytes,
          conciergesBytes: row.concierges_bytes,
        }
      : null;
  },

  async getToggleState() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .select("disabled_toggles, enabled_toggles, plan_toggles")
      .eq("community_id", communityId)
      .maybeSingle();
    if (error) fail("leer los módulos encendidos", error);
    return { disabled: data?.disabled_toggles ?? [], enabled: data?.enabled_toggles ?? [], plan: data?.plan_toggles };
  },

  async setToggleEnabled(key, enabled) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_toggle_enabled", { p_key: key, p_enabled: enabled });
    if (error) fail("cambiar el módulo", error);
  },

  async setPlanToggle(key, included) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_plan_toggle", { p_key: key, p_included: included });
    if (error) fail("cambiar el plan", error);
  },
};
