import type { PhotoRules } from "@/types/site";

/**
 * Fotos que sube la gente (muro, mantención): reconocerlas por su contenido, validarlas contra las
 * reglas del condominio y ubicarlas en su publicación o solicitud. Funciones puras: el servidor las
 * aplica antes de guardar, sin confiar en lo que validó el navegador.
 */

export type PhotoType = "image/webp" | "image/jpeg";
export type PhotoInfo = { type: PhotoType; width: number; height: number };

const ascii = (bytes: Uint8Array, start: number, length: number) =>
  new TextDecoder("latin1").decode(bytes.subarray(start, start + length));

/**
 * Tipo y dimensiones reales de una imagen, leídos de su contenido (no del nombre ni del tipo que
 * declara el navegador). Solo WebP y JPEG: lo que produce la compresión de la app.
 */
export function photoInfo(bytes: Uint8Array): PhotoInfo | null {
  if (bytes.length >= 30 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    const chunk = ascii(bytes, 12, 4);
    if (chunk === "VP8X") {
      const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
      return { type: "image/webp", width, height };
    }
    if (chunk === "VP8 ") {
      const width = (bytes[26] | (bytes[27] << 8)) & 0x3fff;
      const height = (bytes[28] | (bytes[29] << 8)) & 0x3fff;
      return { type: "image/webp", width, height };
    }
    if (chunk === "VP8L" && bytes[20] === 0x2f) {
      const bits = bytes[21] | (bytes[22] << 8) | (bytes[23] << 16) | (bytes[24] << 24);
      return { type: "image/webp", width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    return null;
  }

  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) return null;
      const marker = bytes[offset + 1];
      const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
      // * SOF0–SOF15 (salvo DHT, JPG y DAC): ahí están las dimensiones.
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        const height = (bytes[offset + 5] << 8) | bytes[offset + 6];
        const width = (bytes[offset + 7] << 8) | bytes[offset + 8];
        return { type: "image/jpeg", width, height };
      }
      offset += 2 + length;
    }
  }
  return null;
}

/**
 * Posición de una foto que se agrega a una publicación o solicitud ya creada: después de la última. Se
 * usa la mayor y no la cantidad, porque al quitar fotos quedan huecos y la posición es única.
 */
export function nextPhotoSortOrder(photos: { sortOrder: number }[]): number {
  return photos.reduce((max, photo) => Math.max(max, photo.sortOrder + 1), 0);
}

/** Fotos pedidas que son de la publicación (o solicitud), sin repetir (lo demás se ignora). */
export function photosOfPost(photos: { id: string }[], requested: string[]): string[] {
  const own = new Set(photos.map((photo) => photo.id));
  return [...new Set(requested)].filter((id) => own.has(id));
}

/** Un orden nuevo es válido si trae cada foto de la publicación (o solicitud) exactamente una vez. */
export function isPhotoOrder(photos: { id: string }[], order: string[]): boolean {
  return order.length === photos.length && photosOfPost(photos, order).length === photos.length;
}

/** Valida una foto ya subida contra las reglas del condominio (por su contenido, no por su nombre). */
export function validatePhoto(
  bytes: Uint8Array,
  rules: PhotoRules,
  version: "main" | "thumb" = "main",
): { ok: true; info: PhotoInfo } | { ok: false; message: string } {
  const thumb = version === "thumb";
  const what = thumb ? "La miniatura" : "La foto";
  const maxBytes = thumb ? rules.thumbMaxBytes : rules.maxPhotoBytes;
  const maxDimension = thumb ? rules.thumbDimension : rules.maxPhotoDimension;
  const info = photoInfo(bytes);
  if (!info || info.width === 0 || info.height === 0) {
    return { ok: false, message: `${what} no es una imagen válida (WebP o JPEG).` };
  }
  if (bytes.length > maxBytes) {
    return { ok: false, message: `${what} pesa más de ${formatBytes(maxBytes)}.` };
  }
  if (Math.max(info.width, info.height) > maxDimension) {
    return { ok: false, message: `${what} mide más de ${maxDimension} píxeles por lado.` };
  }
  return { ok: true, info };
}

export type PhotoFile = PhotoInfo & { bytes: Uint8Array };
/** Foto subida y validada: la principal y, si llegó, su miniatura. */
export type UploadedPhoto = PhotoFile & { thumb?: PhotoFile };

/**
 * Lee y valida lo que envía el formulario: `photo` y `thumb`.
 * * La miniatura es opcional: una página abierta antes de esta versión envía solo la foto, y sin miniatura
 * * se muestra la principal.
 */
export async function readPhotoUpload(
  photo: FormDataEntryValue | null,
  thumb: FormDataEntryValue | null,
  rules: PhotoRules,
): Promise<{ ok: true; photo: UploadedPhoto } | { ok: false; message: string }> {
  if (!(photo instanceof Blob)) return { ok: false, message: "La foto no llegó bien. Inténtalo de nuevo." };
  const bytes = new Uint8Array(await photo.arrayBuffer());
  const main = validatePhoto(bytes, rules);
  if (!main.ok) return main;
  if (!(thumb instanceof Blob)) return { ok: true, photo: { ...main.info, bytes } };
  const thumbBytes = new Uint8Array(await thumb.arrayBuffer());
  const small = validatePhoto(thumbBytes, rules, "thumb");
  if (!small.ok) return small;
  return { ok: true, photo: { ...main.info, bytes, thumb: { ...small.info, bytes: thumbBytes } } };
}

export function formatBytes(bytes: number): string {
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toLocaleString("es-CL")} MB` : `${Math.round(bytes / 1000)} KB`;
}
