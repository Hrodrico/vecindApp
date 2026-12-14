import { localDate, zonedToUtc } from "@/lib/datetime";
import type { UpcomingEvent, WallTag } from "@/types/content";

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

export type PostInput = { title: string; body: string; tagId?: string };

/** `currentTagId`: al editar, la publicación conserva su etiqueta aunque ya esté desactivada. */
export function parsePost(
  fields: { title: string; body: string; tagId: string },
  tags: WallTag[],
  currentTagId?: string,
) {
  const title = fields.title.trim();
  const body = fields.body.trim();
  if (!title) return { ok: false as const, message: "Escribe un título." };
  if (title.length > MAX_TITLE)
    return { ok: false as const, message: `El título tiene como máximo ${MAX_TITLE} caracteres.` };
  if (body.length > MAX_BODY)
    return { ok: false as const, message: `El texto tiene como máximo ${MAX_BODY} caracteres.` };
  // * Solo etiquetas activas: las desactivadas se conservan en publicaciones antiguas, pero no se usan en nuevas.
  if (fields.tagId && !tags.some((tag) => tag.id === fields.tagId && (tag.active || tag.id === currentTagId))) {
    return { ok: false as const, message: "Elige una etiqueta de la lista." };
  }
  return { ok: true as const, input: { title, body, tagId: fields.tagId || undefined } satisfies PostInput };
}

export function parseComment(value: string) {
  const body = value.trim();
  if (!body) return { ok: false as const, message: "Escribe un comentario." };
  if (body.length > MAX_COMMENT)
    return { ok: false as const, message: `El comentario tiene como máximo ${MAX_COMMENT} caracteres.` };
  return { ok: true as const, body };
}

export function parseTagName(value: string, tags: WallTag[], editingId?: string) {
  const name = value.trim();
  if (!name) return { ok: false as const, message: "Escribe el nombre de la etiqueta." };
  if (name.length > MAX_TAG)
    return { ok: false as const, message: `El nombre tiene como máximo ${MAX_TAG} caracteres.` };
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
  if (location.length > 120 || note.length > 500)
    return { ok: false as const, message: "El lugar o la nota son demasiado largos." };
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

/**
 * Nombre corto: primer nombre y primer apellido. Va en toda la app, salvo donde el completo identifica a la
 * persona (certificado, Vecinos, Equipo). En Chile el nombre completo suele ser "Nombre(s) Apellido1 Apellido2":
 * con cuatro palabras o más se toma la penúltima; con tres, la segunda ("Juan Pérez Soto" → "Juan Pérez").
 */
export function shortName(fullName: string): string {
  const words = fullName.trim().split(/\s+/);
  if (words.length <= 2) return words.join(" ");
  return `${words[0]} ${words.length === 3 ? words[1] : words[words.length - 2]}`;
}

/**
 * Extracto del texto para la tarjeta: hasta `max` caracteres, cortado en una palabra completa y con
 * "…". `truncated` indica si quedó texto afuera (la tarjeta ofrece "Ver más").
 */
export function excerpt(text: string, max: number): { text: string; truncated: boolean } {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return { text: clean, truncated: false };
  const cut = clean.slice(0, max + 1);
  const lastSpace = cut.lastIndexOf(" ");
  // * Si no hay espacios (una palabra larguísima), se corta en el límite.
  const head = (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : clean.slice(0, max)).replace(/[\s.,;:!?¡¿-]+$/, "");
  return { text: `${head}…`, truncated: true };
}
