import { activeSiteId } from "@/sites";
import type { UserFiles } from "@/lib/files-types";
import type { NewPhoto } from "@/lib/store/types";

/** Fotos en el almacenamiento de archivos: subir, ver y borrar, con cualquier proveedor. */

type StoredPhoto = { storage_path: string; thumb_path: string | null };

const extensions = { "image/webp": "webp", "image/jpeg": "jpg" } as const;

/**
 * Sube una foto y su miniatura a `<community>/<folder>/<id>.<ext>` (`<id>.thumb.<ext>`) y guarda su fila con
 * `insertRow`. Si algo falla a medio camino, borra lo ya subido: sin su fila, los archivos quedarían huérfanos
 * en el bucket (si ni eso se puede, el cron los barre: `orphan_photo_files()`).
 */
export async function storePhoto(
  files: UserFiles,
  bucket: string,
  folder: string,
  photo: NewPhoto,
  insertRow: (paths: { path: string; thumbPath: string | null }) => PromiseLike<{ error: { message: string } | null }>,
): Promise<void> {
  const base = `${activeSiteId}/${folder}/${crypto.randomUUID()}`;
  const path = `${base}.${extensions[photo.type]}`;
  const thumbPath = photo.thumb ? `${base}.thumb.${extensions[photo.thumb.type]}` : null;
  const uploaded: string[] = [];
  const undo = async (what: string, message: string): Promise<never> => {
    if (uploaded.length) await files.remove(bucket, uploaded);
    throw new Error(`No se pudo ${what}: ${message}`);
  };

  const main = await files.upload(bucket, path, photo.bytes, photo.type);
  if (!main.ok) return undo("subir la foto", main.message);
  uploaded.push(path);
  if (photo.thumb && thumbPath) {
    const thumb = await files.upload(bucket, thumbPath, photo.thumb.bytes, photo.thumb.type);
    if (!thumb.ok) return undo("subir la miniatura", thumb.message);
    uploaded.push(thumbPath);
  }
  const { error } = await insertRow({ path, thumbPath });
  if (error) return undo("guardar la foto", error.message);
}

/** Archivos de unas fotos (la principal y, si tiene, la miniatura). */
export const photoFiles = (rows: StoredPhoto[]) =>
  rows.flatMap((row) => (row.thumb_path ? [row.storage_path, row.thumb_path] : [row.storage_path]));

/**
 * Borra los archivos de fotos cuyas filas ya se borraron. Si falla, no se informa como error a la persona (la foto
 * ya no se ve): el cron barre los archivos sin fila (`orphan_photo_files()`).
 */
export async function removePhotoFiles(files: UserFiles, bucket: string, paths: string[]): Promise<void> {
  if (!paths.length) return;
  const result = await files.remove(bucket, paths);
  if (!result.ok)
    console.error(`No se pudieron borrar ${paths.length} archivos de fotos; los barrerá el cron.`, result.message);
}

/**
 * Descarga una foto ya autorizada (su fila se leyó con la sesión de quien pide). Con `thumb`, su miniatura; las fotos
 * subidas antes de las miniaturas no la tienen y se usa la principal.
 */
export async function downloadPhoto(files: UserFiles, bucket: string, row: StoredPhoto, thumb = false) {
  const path = thumb && row.thumb_path ? row.thumb_path : row.storage_path;
  const bytes = await files.download(bucket, path);
  return bytes && { bytes, type: path.endsWith(".jpg") ? "image/jpeg" : "image/webp" };
}
