import type { SystemTasks } from "@/lib/system-types";
import type { ConciergePasskeyRequest } from "@/types/content";
import { createSupabaseAdminClient } from "./admin";
import { fail, passkeyError } from "./errors";
import { supabaseFiles } from "./files";

/** Tareas del sistema con la clave secreta. Es el único archivo que crea ese cliente (ver admin.ts). */
export const supabaseSystem: SystemTasks = {
  files: {
    remove: (bucket, paths) => supabaseFiles(createSupabaseAdminClient()).remove(bucket, paths),
  },

  async getExpiredMaintenancePhotos(limit) {
    const { data, error } = await createSupabaseAdminClient().rpc("expired_maintenance_photos", { p_limit: limit });
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({ id: row.id, path: row.storage_path, thumbPath: row.thumb_path }));
  },

  async forgetMaintenancePhotos(ids) {
    const { data, error } = await createSupabaseAdminClient().rpc("forget_maintenance_photos", { p_ids: ids });
    if (error) throw new Error(error.message);
    return data ?? 0;
  },

  async getOrphanPhotoFiles(limit) {
    const { data, error } = await createSupabaseAdminClient().rpc("orphan_photo_files", { p_limit: limit });
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({ bucket: row.bucket_id, path: row.name }));
  },

  async getPushDeliveries(notificationIds) {
    const { data, error } = await createSupabaseAdminClient().rpc("push_deliveries", { p_ids: notificationIds });
    if (error) throw new Error(error.message);
    return data.map((row) => ({
      notificationId: row.notification_id,
      kind: row.kind,
      letter: row.letter,
      named: row.named,
      boothTerm: row.booth_term,
      endpoint: row.endpoint,
      p256dh: row.p256dh,
      auth: row.auth,
    }));
  },

  async forgetPushDevices(endpoints) {
    const { error } = await createSupabaseAdminClient().rpc("forget_push_subscriptions", { p_endpoints: endpoints });
    if (error) throw new Error(error.message);
  },

  async getConciergePasskeyRequest(id) {
    const { data, error } = await createSupabaseAdminClient().rpc("concierge_passkey_request", { p_id: id });
    // * 22P02: lo que venía en el enlace no es un id.
    if (error?.code === "22P02") return null;
    if (error) fail("leer el QR de la huella", error);
    return data ? toPasskeyRequest(id, data) : null;
  },

  async completeConciergePasskeyRegistration(id, credential) {
    const { error } = await createSupabaseAdminClient().rpc("complete_concierge_passkey_registration", {
      p_id: id,
      p_credential_id: credential.id,
      p_public_key: credential.publicKey,
      p_sign_count: credential.signCount,
      p_transports: credential.transports,
    });
    return error ? passkeyError("registrar la huella", error) : { ok: true };
  },

  async completeConciergePasskeyVerification(id, credentialId, signCount) {
    const { error } = await createSupabaseAdminClient().rpc("complete_concierge_passkey_verification", {
      p_id: id,
      p_credential_id: credentialId,
      p_sign_count: signCount,
    });
    return error ? passkeyError("revisar la huella", error) : { ok: true };
  },
};

/** Lo que responde concierge_passkey_request() (jsonb). */
function toPasskeyRequest(id: string, data: unknown): ConciergePasskeyRequest {
  const row = data as {
    purpose: ConciergePasskeyRequest["purpose"];
    challenge: string;
    conciergeId: string;
    firstName: string;
    name: string;
    status: ConciergePasskeyRequest["status"];
    credential: { id: string; publicKey: string; signCount: number; transports: string[] | null } | null;
  };
  return {
    id,
    purpose: row.purpose,
    challenge: row.challenge,
    conciergeId: row.conciergeId,
    firstName: row.firstName,
    name: row.name,
    status: row.status,
    credential: row.credential && { ...row.credential, transports: row.credential.transports ?? [] },
  };
}
