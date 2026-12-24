import type { SupabaseClient } from "@supabase/supabase-js";
import type { UserFiles } from "@/lib/files-types";
import type { Database } from "@/types/database";

/** Archivos en Supabase Storage. Los permisos los da el cliente: con la sesión, RLS; con la clave secreta, ninguno. */
export function supabaseFiles({ storage }: Pick<SupabaseClient<Database>, "storage">): UserFiles {
  return {
    async upload(bucket, path, bytes, contentType) {
      const { error } = await storage.from(bucket).upload(path, bytes, { contentType, upsert: false });
      return error ? { ok: false, message: error.message } : { ok: true };
    },
    async download(bucket, path) {
      const { data } = await storage.from(bucket).download(path);
      return data && new Uint8Array(await data.arrayBuffer());
    },
    async remove(bucket, paths) {
      const { error } = await storage.from(bucket).remove(paths);
      return error ? { ok: false, message: error.message } : { ok: true };
    },
  };
}
