import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const BATCH = 500;
/** Tope de vueltas por ejecución (500 fotos cada una): el cron corre una vez al mes. */
const MAX_BATCHES = 20;

export type PurgeResult = { deleted: number; error?: string };

/**
 * Borra las fotos de mantención vencidas: primero los archivos (Storage API) y después sus registros. Si falla
 * el borrado de archivos, los registros quedan y se reintenta en la próxima ejecución.
 */
export async function purgeExpiredMaintenancePhotos(): Promise<PurgeResult> {
  const supabase = createSupabaseAdminClient();
  let deleted = 0;
  for (let batch = 0; batch < MAX_BATCHES; batch++) {
    const { data: photos, error } = await supabase.rpc("expired_maintenance_photos", { p_limit: BATCH });
    if (error) return { deleted, error: `No se pudieron leer las fotos vencidas: ${error.message}` };
    if (!photos?.length) break;

    const { error: removeError } = await supabase.storage
      .from("maintenance")
      .remove(photos.map((photo) => photo.storage_path));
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
