import { provider } from "@/lib/provider";
import type { SystemTasks } from "@/lib/system-types";

const BATCH = 500;
/** Tope de vueltas por ejecución (500 fotos cada una): el cron corre una vez al mes. */
const MAX_BATCHES = 20;

export type PurgeResult = { deleted: number; orphans: number; error?: string };

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Borra las fotos de mantención vencidas: primero los archivos (la foto y su miniatura) y después sus registros. Si
 * falla el borrado de archivos, los registros quedan y se reintenta el mes siguiente.
 */
async function purgeExpired(system: SystemTasks): Promise<{ deleted: number; error?: string }> {
  let deleted = 0;
  let doing = "";
  try {
    for (let batch = 0; batch < MAX_BATCHES; batch++) {
      doing = "No se pudieron leer las fotos vencidas";
      const photos = await system.getExpiredMaintenancePhotos(BATCH);
      if (!photos.length) break;

      const paths = photos.flatMap((photo) => (photo.thumbPath ? [photo.path, photo.thumbPath] : [photo.path]));
      const removed = await system.files.remove("maintenance", paths);
      if (!removed.ok) return { deleted, error: `No se pudieron borrar los archivos: ${removed.message}` };

      // * Un archivo que ya no estaba (borrado a mano en el panel) no es un error: su registro también se olvida.
      doing = "No se pudieron olvidar los registros";
      deleted += await system.forgetMaintenancePhotos(photos.map((photo) => photo.id));
      if (photos.length < BATCH) break;
    }
  } catch (error) {
    return { deleted, error: `${doing}: ${reason(error)}` };
  }
  return { deleted };
}

/**
 * Borra los archivos sin registro (de un día o más): restos de una subida o un borrado que se cortó a medio camino.
 * Así nunca queda espacio ocupado por fotos que nadie ve.
 */
async function purgeOrphans(system: SystemTasks): Promise<{ orphans: number; error?: string }> {
  let orphans = 0;
  try {
    for (let batch = 0; batch < MAX_BATCHES; batch++) {
      const files = await system.getOrphanPhotoFiles(BATCH);
      if (!files.length) break;
      // * Los buckets que traiga la base: una lista fija aquí dejaba sin borrar los de módulos nuevos.
      for (const bucket of new Set(files.map((file) => file.bucket))) {
        const paths = files.filter((file) => file.bucket === bucket).map((file) => file.path);
        const removed = await system.files.remove(bucket, paths);
        if (!removed.ok)
          return { orphans, error: `No se pudieron borrar los archivos sin registro: ${removed.message}` };
        orphans += paths.length;
      }
      if (files.length < BATCH) break;
    }
  } catch (error) {
    return { orphans, error: `No se pudieron leer los archivos sin registro: ${reason(error)}` };
  }
  return { orphans };
}

/** Lo que hace el cron mensual de fotos: las de mantención vencidas y los archivos sin registro. */
export async function purgePhotoStorage(): Promise<PurgeResult> {
  const expired = await purgeExpired(provider.system);
  const orphan = await purgeOrphans(provider.system);
  const error = [expired.error, orphan.error].filter(Boolean).join(" ") || undefined;
  return { deleted: expired.deleted, orphans: orphan.orphans, ...(error && { error }) };
}
