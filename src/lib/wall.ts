import { localDate, zonedToUtc } from "@/lib/datetime";
import type { UpcomingEvent, WallTag } from "@/types/content";
import type { WallRules } from "@/types/site";

/**
 * Reglas del muro. Funciones puras: el servidor las aplica antes de guardar, sin confiar en lo que
 * validó el navegador (incluida la compresión de las fotos).
 */

/** Cookie con los avisos de próximos eventos que el vecino ocultó del inicio. */
export const DISMISSED_EVENTS_COOKIE = "dismissed_events";

export const MAX_TITLE = 120;
export const MAX_BODY = 4000;
export const MAX_COMMENT = 1000;
export const MAX_TAG = 40;

export type PhotoType = "image/webp" | "image/jpeg";
export type PhotoInfo = { type: PhotoType; width: number; height: number };

const ascii = (bytes: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...bytes.subarray(start, start + length));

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
 * Posición de una foto que se agrega a una publicación ya publicada: después de la última. Se
 * usa la mayor y no la cantidad, porque al quitar fotos quedan huecos y la posición es única.
 */
export function nextPhotoSortOrder(photos: { sortOrder: number }[]): number {
  return photos.reduce((max, photo) => Math.max(max, photo.sortOrder + 1), 0);
}

/** Fotos pedidas que son de la publicación, sin repetir (lo demás se ignora). */
export function photosOfPost(photos: { id: string }[], requested: string[]): string[] {
  const own = new Set(photos.map((photo) => photo.id));
  return [...new Set(requested)].filter((id) => own.has(id));
}

/** Un orden nuevo es válido si trae cada foto de la publicación exactamente una vez. */
export function isPhotoOrder(photos: { id: string }[], order: string[]): boolean {
  return order.length === photos.length && photosOfPost(photos, order).length === photos.length;
}

/** Valida una foto ya subida contra las reglas del condominio. Devuelve el error o null. */
export function validatePhoto(bytes: Uint8Array, rules: WallRules): { ok: true; info: PhotoInfo } | { ok: false; message: string } {
  const info = photoInfo(bytes);
  if (!info || info.width === 0 || info.height === 0) {
    return { ok: false, message: "La foto no es una imagen válida (WebP o JPEG)." };
  }
  if (bytes.length > rules.maxPhotoBytes) {
    return { ok: false, message: `La foto pesa más de ${formatBytes(rules.maxPhotoBytes)}.` };
  }
  if (Math.max(info.width, info.height) > rules.maxPhotoDimension) {
    return { ok: false, message: `La foto mide más de ${rules.maxPhotoDimension} píxeles por lado.` };
  }
  return { ok: true, info };
}

export function formatBytes(bytes: number): string {
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toLocaleString("es-CL")} MB` : `${Math.round(bytes / 1000)} KB`;
}

export type PostInput = { title: string; body: string; tagId?: string };

/** `currentTagId`: al editar, la publicación conserva su etiqueta aunque ya esté desactivada. */
export function parsePost(fields: { title: string; body: string; tagId: string }, tags: WallTag[], currentTagId?: string) {
  const title = fields.title.trim();
  const body = fields.body.trim();
  if (!title) return { ok: false as const, message: "Escribe un título." };
  if (title.length > MAX_TITLE) return { ok: false as const, message: `El título tiene como máximo ${MAX_TITLE} caracteres.` };
  if (body.length > MAX_BODY) return { ok: false as const, message: `El texto tiene como máximo ${MAX_BODY} caracteres.` };
  // * Solo etiquetas activas: las desactivadas se conservan en publicaciones antiguas, pero no se usan en nuevas.
  if (fields.tagId && !tags.some((tag) => tag.id === fields.tagId && (tag.active || tag.id === currentTagId))) {
    return { ok: false as const, message: "Elige una etiqueta de la lista." };
  }
  return { ok: true as const, input: { title, body, tagId: fields.tagId || undefined } satisfies PostInput };
}

export function parseComment(value: string) {
  const body = value.trim();
  if (!body) return { ok: false as const, message: "Escribe un comentario." };
  if (body.length > MAX_COMMENT) return { ok: false as const, message: `El comentario tiene como máximo ${MAX_COMMENT} caracteres.` };
  return { ok: true as const, body };
}

export function parseTagName(value: string, tags: WallTag[], editingId?: string) {
  const name = value.trim();
  if (!name) return { ok: false as const, message: "Escribe el nombre de la etiqueta." };
  if (name.length > MAX_TAG) return { ok: false as const, message: `El nombre tiene como máximo ${MAX_TAG} caracteres.` };
  if (tags.some((tag) => tag.id !== editingId && tag.name.toLowerCase() === name.toLowerCase())) {
    return { ok: false as const, message: "Ya existe una etiqueta con ese nombre." };
  }
  return { ok: true as const, name };
}

export type UpcomingEventInput = Omit<UpcomingEvent, "id">;

/** Valida el aviso del próximo evento. La fecha y hora se escriben en la zona del condominio. */
export function parseUpcomingEvent(
  fields: { title: string; date: string; time: string; location: string; linkUrl: string; note: string },
  context: { now: Date; timeZone: string },
) {
  const title = fields.title.trim();
  if (!title || title.length > MAX_TITLE) return { ok: false as const, message: "Escribe el nombre del evento." };
  const startsAt = zonedToUtc(fields.date, fields.time || "00:00", context.timeZone);
  if (!startsAt) return { ok: false as const, message: "Revisa la fecha y la hora." };
  if (localDate(startsAt, context.timeZone) < localDate(context.now, context.timeZone)) {
    return { ok: false as const, message: "La fecha ya pasó." };
  }
  const linkUrl = fields.linkUrl.trim();
  if (linkUrl && !isHttpsUrl(linkUrl)) {
    return { ok: false as const, message: "El enlace debe empezar con https:// (formulario o grupo de WhatsApp)." };
  }
  const location = fields.location.trim();
  const note = fields.note.trim();
  if (location.length > 120 || note.length > 500) return { ok: false as const, message: "El lugar o la nota son demasiado largos." };
  return {
    ok: true as const,
    input: {
      title,
      startsAt: startsAt.toISOString(),
      location: location || undefined,
      linkUrl: linkUrl || undefined,
      note: note || undefined,
    } satisfies UpcomingEventInput,
  };
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:" && value.length <= 500;
  } catch {
    return false;
  }
}

/** Eventos que se muestran en el inicio: hasta que termina el día del evento (en la zona del condominio). */
export function visibleUpcomingEvents(events: UpcomingEvent[], now: Date, timeZone: string): UpcomingEvent[] {
  const today = localDate(now, timeZone);
  return events
    .filter((event) => localDate(new Date(event.startsAt), timeZone) >= today)
    .toSorted((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** Cantidad de páginas del muro (al menos una, aunque esté vacío). */
export function pageCount(total: number, perPage: number): number {
  return Math.max(1, Math.ceil(total / perPage));
}

/** Página pedida en la URL (?pagina=2), acotada a las que existen. Sin valor o inválida: la primera. */
export function parsePage(value: string | string[] | undefined, pages: number): number {
  const page = Number(typeof value === "string" ? value : undefined);
  return Number.isInteger(page) && page >= 1 ? Math.min(page, pages) : 1;
}

/**
 * Extracto del texto para la tarjeta: hasta `max` caracteres, cortado en una palabra completa y con
 * "…". `truncated` indica si quedó texto afuera (la tarjeta ofrece "Ver más").
 */
/**
 * Nombre corto para el muro: primer nombre y primer apellido. En Chile el nombre completo suele
 * ser "Nombre(s) Apellido1 Apellido2": con cuatro palabras o más se toma la penúltima; con tres,
 * la segunda ("Juan Pérez Soto" → "Juan Pérez").
 */
export function shortName(fullName: string): string {
  const words = fullName.trim().split(/\s+/);
  if (words.length <= 2) return words.join(" ");
  return `${words[0]} ${words.length === 3 ? words[1] : words[words.length - 2]}`;
}

export function excerpt(text: string, max: number): { text: string; truncated: boolean } {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return { text: clean, truncated: false };
  const cut = clean.slice(0, max + 1);
  const lastSpace = cut.lastIndexOf(" ");
  // * Si no hay espacios (una palabra larguísima), se corta en el límite.
  const head = (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : clean.slice(0, max)).replace(/[\s.,;:!?¡¿-]+$/, "");
  return { text: `${head}…`, truncated: true };
}
