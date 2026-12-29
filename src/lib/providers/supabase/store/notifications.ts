import { createSupabaseClient } from "../server";
import { fail } from "../errors";
import { parseNotification } from "@/lib/app-notifications";
import type { NotificationsStore } from "@/lib/store/types";

/** La campana y los avisos al celular. */
export const notificationsStore: NotificationsStore = {
  // * RLS entrega solo las de la sesión: `personId` no hace falta.
  async getNotifications() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("notifications")
      .select("id, kind, data, created_at, read_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) fail("leer las notificaciones", error);
    return data.flatMap((row) => parseNotification(row) ?? []);
  },

  async markNotificationRead(id) {
    const supabase = await createSupabaseClient();
    const { data: row, error } = await supabase
      .from("notifications")
      .select("id, kind, data, created_at, read_at")
      .eq("id", id)
      .maybeSingle();
    if (error) fail("leer la notificación", error);
    if (!row) return null;
    if (!row.read_at) {
      const readAt = new Date().toISOString();
      const { error: updateError } = await supabase.from("notifications").update({ read_at: readAt }).eq("id", id);
      if (updateError) fail("marcar la notificación como leída", updateError);
      row.read_at = readAt;
    }
    return parseNotification(row);
  },

  async markAllNotificationsRead() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .is("read_at", null)
      .select("id");
    if (error) fail("marcar las notificaciones como leídas", error);
    return data.length;
  },

  async savePushDevice({ endpoint, p256dh, auth }) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("save_push_subscription", {
      p_endpoint: endpoint,
      p_p256dh: p256dh,
      p_auth: auth,
    });
    if (error) fail("activar los avisos en este dispositivo", error);
    return data;
  },

  async hasPushDevice(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("push_subscriptions").select("id").eq("id", id).maybeSingle();
    if (error) fail("leer los avisos de este dispositivo", error);
    return data !== null;
  },

  async deletePushDevice(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("delete_push_subscription", { p_id: id });
    if (error) fail("desactivar los avisos en este dispositivo", error);
  },
};
