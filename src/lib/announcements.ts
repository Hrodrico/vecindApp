import { z } from "zod";
import { addDays, dayLabel } from "@/lib/datetime";
import { requiredText } from "@/lib/form-schemas";
import { can, type Actor } from "@/lib/roles";
import type {
  Announcement,
  AnnouncementEdit,
  AnnouncementInput,
  AnnouncementKind,
  AnnouncementReadCount,
  AnnouncementTemplateInput,
  AnnouncementWhen,
} from "@/types/content";

/**
 * Reglas de los avisos: el canal de la conserjería y la administración con la comunidad (trabajos, cortes, algo
 * perdido, comunicados). A diferencia del muro, sin comentarios ni me gusta, y con un último día en que se muestran.
 */

/** En la dirección del aviso recién publicado: su autor lo ve sin marcarlo leído, así su copia en la campana llega como a todos. */
export const JUST_PUBLISHED = "publicado";

export const MAX_ANNOUNCEMENT_TITLE = 100;
export const MAX_ANNOUNCEMENT_BODY = 2000;
/** Hasta cuándo se puede dejar a la vista, desde hoy. */
export const MAX_VISIBLE_DAYS = 365;
/** Los que muestra el inicio (el más importante, para que los accesos queden a la vista); el resto, en Avisos. */
export const HOME_ANNOUNCEMENTS = 1;
export const ANNOUNCEMENTS_PER_PAGE = 10;

/** En el orden en que se ofrecen: lo de todos los días primero. */
export const announcementKinds: AnnouncementKind[] = ["works", "service", "lost_found", "notice"];

export const announcementKindLabels: Record<AnnouncementKind, string> = {
  works: "Trabajos y visitas técnicas",
  service: "Cortes y seguridad",
  lost_found: "Perdido o encontrado",
  notice: "Comunicado",
};

export const isAnnouncementKind = (value: string): value is AnnouncementKind =>
  (announcementKinds as string[]).includes(value);

/** Días que queda a la vista si no se dice otra cosa (0: solo hoy). */
const visibleDays: Record<AnnouncementKind, number> = { works: 0, service: 0, lost_found: 7, notice: 7 };

/** Último día a la vista que se propone: lo propio del tipo y, si ocurre después, ese día. */
export function defaultVisibleUntil(kind: AnnouncementKind, today: string, eventOn?: string): string {
  const byKind = addDays(today, visibleDays[kind]);
  return eventOn && eventOn > byKind ? eventOn : byKind;
}

/** Cortes y seguridad parten con la casilla del celular marcada: son los que no pueden esperar. */
export const defaultPush = (kind: AnnouncementKind) => kind === "service";

/** De 22:00 a 8:00, avisar al celular puede despertar a la gente. `time`: "HH:MM" del condominio. */
export const isNightTime = (time: string) => time >= "22:00" || time < "08:00";

export const resolveLabel = (kind: AnnouncementKind) =>
  kind === "lost_found" ? "Ya apareció" : kind === "notice" ? "Dejar de mostrar" : "Ya terminó";

/** Cómo se lee un aviso cerrado. */
export const resolvedLabel = (kind: AnnouncementKind) =>
  kind === "lost_found" ? "Ya apareció" : kind === "notice" ? "Ya no está vigente" : "Ya terminó";

/** Vigente: publicado, sin cerrar y dentro de su plazo. */
export const isCurrent = (item: Pick<Announcement, "resolvedAt" | "visibleUntil">, today: string) =>
  !item.resolvedAt && item.visibleUntil >= today;

/**
 * * Lo perdido o encontrado deja de verse para los vecinos apenas se cierra: la foto puede tener datos de alguien
 * * (un pase escolar). Quien publica lo sigue viendo en los anteriores. La base repite la regla en su RLS.
 */
export const visibleToNeighbors = (item: Pick<Announcement, "kind" | "resolvedAt" | "visibleUntil">, today: string) =>
  item.kind !== "lost_found" || isCurrent(item, today);

/** Quién mira los avisos: en el modo demo decide qué ve (en la base, RLS). `today`: el día en el condominio. */
export type AnnouncementViewer = { personId: string; unitIds: string[]; publisher: boolean; today: string };

export function canViewAnnouncement(
  item: Pick<Announcement, "kind" | "resolvedAt" | "visibleUntil" | "unitIds">,
  viewer: AnnouncementViewer,
): boolean {
  if (viewer.publisher) return true;
  const forThem = item.unitIds.length === 0 || item.unitIds.some((id) => viewer.unitIds.includes(id));
  return forThem && visibleToNeighbors(item, viewer.today);
}

/** Corregir, cerrar o borrar: la administración, cualquiera; el resto de quienes publican, los de su perfil. */
export function canEditAnnouncement(actor: Actor & { id: string }, item: Pick<Announcement, "authorId">): boolean {
  if (can(actor, "announcements:manage")) return true;
  return can(actor, "announcements:publish") && item.authorId === actor.id;
}

/** En el inicio: cortes y seguridad primero, luego los que aún no abre y, entre iguales, el más nuevo. */
export function homeOrder(items: Announcement[]): Announcement[] {
  const rank = (item: Announcement) => (item.kind === "service" ? 0 : 2) + (item.read ? 1 : 0);
  return items.toSorted((a, b) => rank(a) - rank(b) || b.publishedAt.localeCompare(a.publishedAt));
}

/** "Hoy, 10:00 – 12:00", "Mañana, hasta las 18:00", "sáb 19 dic" o null si no tiene fecha. */
export function whenLabel(when: AnnouncementWhen, today: string, locale: string): string | null {
  if (!when.eventOn) return null;
  const day = dayLabel(when.eventOn, today, locale);
  const { fromTime, toTime } = when;
  if (fromTime && toTime) return `${day}, ${fromTime} – ${toTime}${toTime <= fromTime ? " (+1)" : ""}`;
  if (fromTime) return `${day}, desde las ${fromTime}`;
  if (toTime) return `${day}, hasta las ${toTime}`;
  return day;
}

/** "Lo leyeron 32 de 50 viviendas". */
export function readCountLabel({ read, total }: AnnouncementReadCount): string {
  if (total === 0) return "Sin viviendas que lo reciban";
  if (read === 0) return `Aún no lo lee nadie (${total === 1 ? "1 vivienda" : `${total} viviendas`})`;
  if (total === 1) return "Lo leyó la vivienda";
  return `${read === 1 ? "Lo leyó" : "Lo leyeron"} ${read} de ${total} viviendas`;
}

// * ---------- Validación ----------

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Una fecha que existe (no "2026-02-31"). */
const isDate = (value: string) => {
  if (!DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};

const bodySchema = z
  .string()
  .transform((value) => value.replace(/\r\n/g, "\n").trim())
  .refine((value) => value.length <= MAX_ANNOUNCEMENT_BODY, `Usa hasta ${MAX_ANNOUNCEMENT_BODY} caracteres.`);

/** Lo que llega del formulario, sin validar. */
export type AnnouncementFields = {
  title: string;
  body: string;
  eventOn: string;
  fromTime: string;
  toTime: string;
  visibleUntil: string;
};

export type AnnouncementErrors = Partial<Record<keyof AnnouncementFields | "kind" | "unitIds", string>>;

type Parsed<T> = { ok: true; input: T } | { ok: false; errors: AnnouncementErrors };

/**
 * Valida el contenido de un aviso. Al corregir uno (`original`), se aceptan las fechas que ya tenía aunque hayan
 * pasado: si no, no se podría arreglar el texto de uno de ayer.
 */
export function parseAnnouncementEdit(
  fields: AnnouncementFields,
  today: string,
  original?: Pick<AnnouncementEdit, "eventOn" | "visibleUntil">,
): Parsed<AnnouncementEdit> {
  const errors: AnnouncementErrors = {};
  const title = requiredText("título", MAX_ANNOUNCEMENT_TITLE).safeParse(fields.title);
  if (!title.success) errors.title = title.error.issues[0].message;
  const body = bodySchema.safeParse(fields.body);
  if (!body.success) errors.body = body.error.issues[0].message;

  const eventOn = fields.eventOn.trim();
  if (eventOn) {
    if (!isDate(eventOn)) errors.eventOn = "Elige una fecha válida.";
    else if (eventOn < today && eventOn !== original?.eventOn) errors.eventOn = "Elige hoy o una fecha futura.";
    else if (eventOn > addDays(today, MAX_VISIBLE_DAYS)) errors.eventOn = "Elige una fecha dentro de un año.";
  } else if (fields.fromTime || fields.toTime) errors.eventOn = "Indica qué día.";
  for (const key of ["fromTime", "toTime"] as const)
    if (fields[key] && !TIME.test(fields[key])) errors[key] = "Escribe la hora, ej: 18:00.";
  if (!errors.toTime && fields.toTime && fields.toTime === fields.fromTime)
    errors.toTime = "Debe ser distinta de la hora de inicio.";

  const visibleUntil = fields.visibleUntil.trim();
  if (!isDate(visibleUntil)) errors.visibleUntil = "Elige una fecha válida.";
  else if (visibleUntil < today && visibleUntil !== original?.visibleUntil)
    errors.visibleUntil = "Elige hoy o una fecha futura.";
  else if (visibleUntil > addDays(today, MAX_VISIBLE_DAYS)) errors.visibleUntil = "Elige una fecha dentro de un año.";
  else if (eventOn && !errors.eventOn && visibleUntil < eventOn)
    errors.visibleUntil = "Debe verse al menos hasta el día en que ocurre.";

  if (Object.keys(errors).length > 0 || !title.success || !body.success) return { ok: false, errors };
  return {
    ok: true,
    input: {
      title: title.data,
      body: body.data,
      ...(eventOn && { eventOn }),
      ...(fields.fromTime && { fromTime: fields.fromTime }),
      ...(fields.toTime && { toTime: fields.toTime }),
      visibleUntil,
    },
  };
}

/** Valida un aviso nuevo. `audience`: "all" o "units"; con "units", al menos una vivienda conocida. */
export function parseAnnouncement(
  fields: AnnouncementFields & { kind: string; audience: string; unitIds: string[]; push: boolean },
  today: string,
  isUnit: (id: string) => boolean,
): Parsed<AnnouncementInput> {
  const edit = parseAnnouncementEdit(fields, today);
  const errors: AnnouncementErrors = edit.ok ? {} : { ...edit.errors };
  if (!isAnnouncementKind(fields.kind)) errors.kind = "Elige qué tipo de aviso es.";
  const unitIds = fields.audience === "units" ? [...new Set(fields.unitIds)] : [];
  if (fields.audience === "units" && unitIds.length === 0) errors.unitIds = "Elige al menos una vivienda.";
  else if (!unitIds.every(isUnit)) errors.unitIds = "Elige viviendas de la lista.";
  if (!edit.ok || !isAnnouncementKind(fields.kind) || Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, input: { ...edit.input, kind: fields.kind, unitIds, push: fields.push } };
}

/** Un PDF por su contenido (no por su nombre ni por el tipo que declara el navegador). */
export function isPdf(bytes: Uint8Array): boolean {
  return new TextDecoder("latin1").decode(bytes.subarray(0, 5)) === "%PDF-";
}

/** Nombre del documento sin rutas ni caracteres de control, siempre terminado en ".pdf". */
export function documentName(name: string): string {
  const clean = name
    .replace(/^.*[\\/]/, "")
    .replace(/[\p{Cc}"<>:|?*]/gu, "")
    .replace(/\.pdf$/i, "")
    .trim()
    .slice(0, 100);
  return `${clean || "Documento"}.pdf`;
}

/** "1,2 MB" o "340 KB". */
export function documentSize(bytes: number): string {
  return bytes >= 1_000_000
    ? `${(bytes / 1_000_000).toLocaleString("es-CL", { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

// * ---------- Avisos rápidos ----------

/** Pocos, para que quepan a la vista y se elijan sin buscar. */
export const MAX_TEMPLATES = 12;

/** Cuánto queda a la vista un aviso rápido, desde que se publica. */
export const templateDayOptions = [0, 1, 2, 3, 7, 14, 30] as const;

/** "Solo hoy", "Hasta mañana", "3 días". */
export const templateDaysLabel = (days: number) =>
  days === 0 ? "Solo hoy" : days === 1 ? "Hasta mañana" : days === 7 ? "Una semana" : `${days} días`;

/** Último día a la vista de un aviso rápido publicado hoy: sus días y, si ocurre después, ese día. */
export function templateVisibleUntil(days: number, today: string, eventOn?: string): string {
  const byDays = addDays(today, days);
  return eventOn && eventOn > byDays ? eventOn : byDays;
}

/** Lo que llega del formulario de un aviso rápido, sin validar. */
export type TemplateFields = { kind: string; title: string; body: string; visibleDays: string; push: boolean };
export type TemplateErrors = Partial<Record<"kind" | "title" | "body" | "visibleDays", string>>;

export function parseAnnouncementTemplate(
  fields: TemplateFields,
): { ok: true; input: AnnouncementTemplateInput } | { ok: false; errors: TemplateErrors } {
  const errors: TemplateErrors = {};
  if (!isAnnouncementKind(fields.kind)) errors.kind = "Elige qué tipo de aviso es.";
  const title = requiredText("título", MAX_ANNOUNCEMENT_TITLE).safeParse(fields.title);
  if (!title.success) errors.title = title.error.issues[0].message;
  const body = bodySchema.safeParse(fields.body);
  if (!body.success) errors.body = body.error.issues[0].message;
  const days = Number(fields.visibleDays);
  if (!(templateDayOptions as readonly number[]).includes(days)) errors.visibleDays = "Elige hasta cuándo se ve.";
  if (!isAnnouncementKind(fields.kind) || !title.success || !body.success || errors.visibleDays)
    return { ok: false, errors };
  return {
    ok: true,
    input: { kind: fields.kind, title: title.data, body: body.data, visibleDays: days, push: fields.push },
  };
}
