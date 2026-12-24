import { createSupabaseAdminClient } from "@/lib/providers/supabase/admin";

const BATCH = 500;
/** Tope de vueltas por ejecución (500 fotos cada una): el cron corre una vez al mes. */
const MAX_BATCHES = 20;

export type PurgeResult = { deleted: number; orphans: number; error?: string };

type Admin = ReturnType<typeof createSupabaseAdminClient>;

/**
 * Borra las fotos de mantención vencidas: primero los archivos (la foto y su miniatura, con la Storage API) y
 * después sus registros. Si falla el borrado de archivos, los registros quedan y se reintenta el mes siguiente.
 */
async function purgeExpired(supabase: Admin): Promise<{ deleted: number; error?: string }> {
  let deleted = 0;
  for (let batch = 0; batch < MAX_BATCHES; batch++) {
    const { data: photos, error } = await supabase.rpc("expired_maintenance_photos", { p_limit: BATCH });
    if (error) return { deleted, error: `No se pudieron leer las fotos vencidas: ${error.message}` };
    if (!photos?.length) break;

    const paths = photos.flatMap((photo) =>
      photo.thumb_path ? [photo.storage_path, photo.thumb_path] : [photo.storage_path],
    );
    const { error: removeError } = await supabase.storage.from("maintenance").remove(paths);
    if (removeError) return { deleted, error: `No se pudieron borrar los archivos: ${removeError.message}` };
    // * Un archivo que ya no estaba (borrado a mano en el panel) no es un error: su registro también se olvida.
    const ids = photos.map((photo) => photo.id);

    const { data: count, error: forgetError } = await supabase.rpc("forget_maintenance_photos", { p_ids: ids });
    if (forgetError) return { deleted, error: `No se pudieron olvidar los registros: ${forgetError.message}` };
    deleted += count ?? 0;
    if (photos.length < BATCH) break;
  }
  return { deleted };
}

/**
 * Borra los archivos sin registro (de un día o más): restos de una subida o un borrado que se cortó a medio camino.
 * Así nunca queda espacio ocupado por fotos que nadie ve.
 */
async function purgeOrphans(supabase: Admin): Promise<{ orphans: number; error?: string }> {
  let orphans = 0;
  for (let batch = 0; batch < MAX_BATCHES; batch++) {
    const { data: files, error } = await supabase.rpc("orphan_photo_files", { p_limit: BATCH });
    if (error) return { orphans, error: `No se pudieron leer los archivos sin registro: ${error.message}` };
    if (!files?.length) break;
    // * Los buckets que traiga la base: una lista fija aquí dejaba sin borrar los de módulos nuevos.
    for (const bucket of new Set(files.map((file) => file.bucket_id))) {
      const names = files.filter((file) => file.bucket_id === bucket).map((file) => file.name);
      if (!names.length) continue;
      const { error: removeError } = await supabase.storage.from(bucket).remove(names);
      if (removeError)
        return { orphans, error: `No se pudieron borrar los archivos sin registro: ${removeError.message}` };
      orphans += names.length;
    }
    if (files.length < BATCH) break;
  }
  return { orphans };
}

/** Lo que hace el cron mensual de fotos: las de mantención vencidas y los archivos sin registro. */
export async function purgePhotoStorage(): Promise<PurgeResult> {
  const supabase = createSupabaseAdminClient();
  const expired = await purgeExpired(supabase);
  const orphan = await purgeOrphans(supabase);
  const error = [expired.error, orphan.error].filter(Boolean).join(" ") || undefined;
  return { deleted: expired.deleted, orphans: orphan.orphans, ...(error && { error }) };
}
