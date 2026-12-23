import { conciergeStatusLabels } from "@/lib/concierges";
import { formatMoment } from "@/lib/datetime";
import { frequentRelationLabels, frequentStatusLabels } from "@/lib/frequent-visitors";
import { closeReasonLabels, instructionLabels, parcelStatusLabels } from "@/lib/parcels";
import { formatPlate } from "@/lib/plate";
import { relationLabels } from "@/lib/residents";
import { isRole, roleLabels } from "@/lib/roles";
import { formatRut } from "@/lib/rut";
import { visitorKindLabels, visitorParkingLabels } from "@/lib/visitors";
import { isPermitSchedule, permitScheduleLabels } from "@/lib/work-permits";
import { excerpt } from "@/lib/wall";
import type {
  AuditAction,
  AuditEntry,
  ConciergeStatus,
  FrequentVisitorRelation,
  FrequentVisitorStatus,
  ParcelCloseReason,
  ParcelInstruction,
  ParcelStatus,
  UnitRelation,
  VisitorKind,
  VisitorParking,
} from "@/types/content";
import { announcementKindLabels, isAnnouncementKind } from "@/lib/announcements";
import { isLogbookKind, isLogbookStatus, logbookKindLabels, logbookStatusLabels } from "@/lib/logbook";
import { boothTermLabels, isBoothTerm } from "@/lib/booth-terms";

/**
 * Reglas para mostrar la auditoría (solo el super administrador): agrupar las tablas por área,
 * redactar cada cambio ("Ana Pérez borró la patente BBCC-12 · Casa 7") y listar qué campos cambiaron,
 * con viviendas, personas, perfiles y fechas por su nombre y no por su id.
 */

export type AuditArea =
  | "residents"
  | "parking"
  | "visitors"
  | "wall"
  | "pets"
  | "parcels"
  | "announcements"
  | "logbook"
  | "community"
  | "concierges"
  | "settings";

/** `slug`: cómo va en la URL (?area=vecinos), en español como las rutas. */
export const auditAreas: Record<AuditArea, { slug: string; label: string; tables: string[] }> = {
  residents: {
    slug: "vecinos",
    label: "Vecinos",
    tables: ["people", "unit_members", "vehicles", "units", "secure_login", "blocked_people"],
  },
  parking: {
    slug: "estacionamientos",
    label: "Estacionamientos",
    tables: ["parking_reservations", "parking_work_permits", "parking_spots"],
  },
  visitors: {
    slug: "visitas",
    label: "Visitas",
    tables: ["visitor_entries", "visitor_passes", "frequent_visitors", "frequent_visitor_plates"],
  },
  wall: {
    slug: "muro",
    label: "Muro",
    tables: ["wall_posts", "wall_photos", "wall_comments", "wall_tags", "upcoming_events"],
  },
  pets: { slug: "mascotas", label: "Mascotas", tables: ["pets", "pet_photos"] },
  parcels: { slug: "encomiendas", label: "Encomiendas", tables: ["parcels", "expected_parcels"] },
  announcements: {
    slug: "avisos",
    label: "Avisos",
    tables: ["announcements", "announcement_photos", "announcement_templates"],
  },
  logbook: {
    slug: "libro",
    label: "Libro de novedades",
    tables: ["logbook_entries", "logbook_photos", "logbook_phrases"],
  },
  community: {
    slug: "comunidad",
    label: "Comunidad",
    tables: ["directory_groups", "directory_contacts", "directory_bank_accounts", "directory_links", "directory_notes"],
  },
  concierges: { slug: "conserjes", label: "Conserjes", tables: ["concierges"] },
  settings: {
    slug: "configuracion",
    label: "Configuración",
    tables: ["communities", "community_settings", "downtimes"],
  },
};

/** Qué acciones se ven: por defecto, lo que se editó o borró (lo que suele generar dudas). */
export type AuditFilter = "changes" | "deleted" | "all";

export const auditFilters: Record<AuditFilter, { slug: string; label: string; actions: AuditAction[] }> = {
  changes: { slug: "cambios", label: "Editó y borró", actions: ["UPDATE", "DELETE"] },
  deleted: { slug: "borrados", label: "Solo borrados", actions: ["DELETE"] },
  all: { slug: "todo", label: "Todo", actions: ["INSERT", "UPDATE", "DELETE"] },
};

/** Filtros de la URL (?accion=cambios&area=vecinos), con valores por defecto si no vienen o no sirven. */
export function parseAuditParams(params: Record<string, string | string[] | undefined>): {
  filter: AuditFilter;
  area?: AuditArea;
} {
  const value = (key: string) => (typeof params[key] === "string" ? params[key] : undefined);
  const bySlug = <K extends string>(options: Record<K, { slug: string }>, slug: string | undefined) =>
    (Object.keys(options) as K[]).find((key) => options[key].slug === slug);
  return { filter: bySlug(auditFilters, value("accion")) ?? "changes", area: bySlug(auditAreas, value("area")) };
}

/** Nombres para mostrar ids y fechas: viviendas, personas y estacionamientos del condominio. */
export type AuditContext = {
  units: Map<string, string>;
  people: Map<string, string>;
  spots: Map<string, string>;
  /** Nombre de cada módulo y sección (interruptores de Administración). */
  toggles: Map<string, string>;
  /** Nombre de cada conserje de la caseta (conserje de turno). */
  concierges?: Map<string, string>;
  now: Date;
  locale: string;
  timeZone: string;
};

type Data = Record<string, unknown>;

const text = (value: unknown) => (typeof value === "string" ? value : "");

/** Qué es cada registro, con artículo: "la patente", "la reserva"… */
const nouns: Record<string, string> = {
  people: "a la persona",
  unit_members: "a una persona en una vivienda",
  vehicles: "la patente",
  units: "la vivienda",
  parking_reservations: "la reserva",
  parking_spots: "el estacionamiento",
  parking_work_permits: "el permiso por obra",
  visitor_entries: "el ingreso de",
  visitor_passes: "la autorización de",
  frequent_visitors: "la visita frecuente",
  frequent_visitor_plates: "la patente de una visita frecuente",
  wall_posts: "la publicación",
  wall_photos: "una foto del muro",
  wall_comments: "un comentario",
  wall_tags: "la etiqueta",
  upcoming_events: "el próximo evento",
  pets: "la mascota",
  pet_photos: "una foto de mascota",
  parcels: "la encomienda de",
  expected_parcels: "el anuncio de una encomienda de",
  announcements: "el aviso",
  announcement_photos: "una foto de un aviso",
  announcement_templates: "el aviso rápido",
  logbook_entries: "en el libro de novedades",
  logbook_photos: "una foto del libro de novedades",
  logbook_phrases: "la frase rápida",
  directory_groups: "un grupo del directorio",
  directory_contacts: "el contacto",
  directory_bank_accounts: "la cuenta bancaria",
  directory_links: "el enlace",
  directory_notes: "la información útil",
  communities: "el condominio",
  community_settings: "la configuración",
  downtimes: "la mantención de la app",
  concierges: "al conserje",
  blocked_people: "a",
  // * No es una tabla: lo registra reset_secure_login() (las tablas de auth no tienen auditoría).
  secure_login: "el ingreso seguro de",
};

const keys = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

/**
 * Interruptores que cambió una edición de la configuración. Los que parten apagados se guardan en
 * `enabled_toggles` y el resto en `disabled_toggles`: encender es entrar a la primera o salir de la segunda.
 */
function toggleChanges(entry: AuditEntry): { on: string[]; off: string[] } {
  if (entry.table !== "community_settings" || entry.action !== "UPDATE") return { on: [], off: [] };
  const before = entry.oldData ?? {};
  const after = entry.newData ?? {};
  const added = (field: string) => keys(after[field]).filter((key) => !keys(before[field]).includes(key));
  const removed = (field: string) => keys(before[field]).filter((key) => !keys(after[field]).includes(key));
  return {
    on: [...added("enabled_toggles"), ...removed("disabled_toggles")],
    off: [...removed("enabled_toggles"), ...added("disabled_toggles")],
  };
}

/** Módulos y secciones que entraron o salieron del plan (Módulos contratados). */
function planChanges(entry: AuditEntry): { on: string[]; off: string[] } {
  if (entry.table !== "community_settings" || entry.action !== "UPDATE") return { on: [], off: [] };
  const before = keys(entry.oldData?.plan_toggles);
  const after = keys(entry.newData?.plan_toggles);
  return { on: after.filter((key) => !before.includes(key)), off: before.filter((key) => !after.includes(key)) };
}

const verbs: Record<AuditAction, string> = { INSERT: "agregó", UPDATE: "editó", DELETE: "borró" };

/** Verbo del cambio; algunos cambios tienen uno más claro que "editó" (ej: cancelar una reserva). */
function verbFor(entry: AuditEntry): string {
  const before = entry.oldData ?? {};
  const after = entry.newData ?? {};
  if (entry.action === "UPDATE") {
    if (entry.table === "parking_reservations" && !before.cancelled_at && after.cancelled_at) return "canceló";
    if (entry.table === "parking_work_permits" && !before.closed_at && after.closed_at)
      return after.close_reason ? "anuló" : "terminó";
    if (entry.table === "parking_work_permits" && before.ends_on !== after.ends_on) return "extendió";
    if (entry.table === "people" && before.active === true && after.active === false) return "dio de baja";
    if (entry.table === "people" && before.active === false && after.active === true) return "reactivó";
    // * Solo con el mismo perfil: quien deja el comité deja de ser responsable, y eso ya es un cambio de perfil.
    if (
      entry.table === "people" &&
      before.role === after.role &&
      Boolean(before.committee_responsible) !== Boolean(after.committee_responsible)
    )
      return after.committee_responsible ? "nombró responsable del comité a" : "quitó como responsable del comité a";
    if (entry.table === "visitor_entries" && !before.exited_at && after.exited_at) return "registró la salida de";
    if (entry.table === "visitor_passes" && !before.cancelled_at && after.cancelled_at) return "anuló";
    if (entry.table === "visitor_passes" && !before.used_at && after.used_at) return "usó";
    if (entry.table === "frequent_visitors" && before.status !== after.status) {
      if (after.status === "approved") return "aprobó";
      if (after.status === "rejected") return "rechazó";
      if (after.status === "removed") return "dio de baja";
    }
    if (entry.table === "parcels" && before.status !== after.status)
      return after.status === "delivered" ? "entregó" : "cerró sin entregar";
    if (entry.table === "parcels" && !before.not_mine_at && after.not_mine_at) return 'marcó "No es mío" en';
    if (
      entry.table === "parcels" &&
      (before.unit_id !== after.unit_id || before.recipient_name !== after.recipient_name)
    )
      return "corrigió";
    if (entry.table === "frequent_visitor_plates" && !before.approved && after.approved) return "aprobó";
    if (entry.table === "concierges" && before.status !== after.status) {
      if (before.status === "pending" && after.status === "approved") return "aprobó";
      if (after.status === "approved") return "reactivó";
      if (after.status === "rejected") return "rechazó";
      if (after.status === "inactive") return "dio de baja";
    }
  }
  if (entry.table === "logbook_entries" && entry.action === "UPDATE") {
    if (before.status !== after.status) return after.status === "closed" ? "cerró un reclamo" : "reabrió un reclamo";
    if (before.response !== after.response) return "respondió un reclamo";
    return "corrigió";
  }
  if (entry.table === "logbook_entries" && entry.action === "INSERT") return "anotó";
  if (entry.table === "announcements" && entry.action === "UPDATE") {
    if (!before.published_at && after.published_at) return "publicó";
    if (!before.resolved_at && after.resolved_at) return "cerró";
    if (before.resolved_at && !after.resolved_at) return "volvió a mostrar";
  }
  if (entry.table === "parcels" && entry.action === "INSERT" && after.close_reason === "refused") return "no recibió";
  if ((entry.table === "visitor_entries" || entry.table === "parcels") && entry.action === "INSERT") return "registró";
  if (entry.table === "secure_login") return "restableció";
  if (entry.table === "blocked_people") return entry.action === "DELETE" ? "desbloqueó" : "bloqueó";
  // * Antes que encender y apagar: cambiar el plan también mueve el interruptor.
  const plan = planChanges(entry);
  if (plan.on.length > 0 && plan.off.length === 0) return "contrató";
  if (plan.off.length > 0 && plan.on.length === 0) return "quitó del plan";
  const toggles = toggleChanges(entry);
  if (toggles.on.length > 0 && toggles.off.length === 0) return "encendió";
  if (toggles.off.length > 0 && toggles.on.length === 0) return "apagó";
  return verbs[entry.action];
}

/** Verbos que ya dicen qué es: después va directo el nombre. */
const fullVerbs = new Set([
  "registró la salida de",
  "encendió",
  "apagó",
  "contrató",
  "quitó del plan",
  "nombró responsable del comité a",
  "quitó como responsable del comité a",
]);

/** Ej: "borró la patente", "canceló la reserva", "registró el ingreso de". */
export function auditSentence(entry: AuditEntry): string {
  const verb = verbFor(entry);
  if (fullVerbs.has(verb)) return verb;
  return `${verb} ${nouns[entry.table] ?? `un registro de ${entry.table}`}`;
}

/** De qué registro se trata, ej: "BBCC-12 · Casa 7" o "Ana Pérez · Casa 12". */
export function auditTarget(entry: AuditEntry, context: AuditContext): string {
  const data: Data = { ...entry.oldData, ...entry.newData };
  const unit = context.units.get(text(data.unit_id));
  const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(" · ");
  switch (entry.table) {
    case "people":
      return text(data.full_name);
    case "unit_members":
      return join(context.people.get(text(data.person_id)), unit);
    case "blocked_people":
      return context.people.get(text(data.person_id)) ?? "";
    case "vehicles":
      return join(formatPlate(text(data.plate)), unit);
    case "parking_reservations":
      return join(
        context.spots.get(text(data.spot_id)),
        unit,
        data.starts_at ? moment(text(data.starts_at), context) : undefined,
      );
    case "parking_work_permits":
      return join(context.spots.get(text(data.spot_id)), unit);
    case "visitor_entries":
      return join(
        `${text(data.first_name)} ${text(data.last_name)}`.trim() || text(data.description) || "Sin identificar",
        unit,
      );
    case "visitor_passes":
    case "frequent_visitors":
      return join(text(data.company), `${text(data.first_name)} ${text(data.last_name)}`.trim(), unit);
    case "parcels":
      return join(text(data.recipient_name), unit);
    case "expected_parcels":
      return join(context.people.get(text(data.person_id)), unit);
    case "concierges":
      return `${text(data.first_name)} ${text(data.last_name)}`.trim();
    case "frequent_visitor_plates":
      return formatPlate(text(data.plate));
    case "logbook_entries":
      return join(`"${excerpt(text(data.activity), 60).text}"`, unit);
    case "logbook_phrases":
      return `"${text(data.text)}"`;
    case "wall_comments":
      return `"${excerpt(text(data.body), 60).text}"`;
    case "downtimes":
      return data.starts_at ? moment(text(data.starts_at), context) : "";
    case "community_settings": {
      const plan = planChanges(entry);
      const { on, off } = plan.on.length + plan.off.length > 0 ? plan : toggleChanges(entry);
      return [...on, ...off].map((key) => context.toggles.get(key) ?? key).join(", ");
    }
    default:
      return text(data.title) || text(data.name) || text(data.label) || text(data.full_name);
  }
}

/** Campos que no aportan al leer un cambio (ids internos y las marcas de auditoría). */
const hidden = new Set([
  "id",
  "community_id",
  "created_at",
  "created_by",
  "updated_at",
  "updated_by",
  "auth_user_id",
  "storage_path",
  "visitor_pass_id",
  "photo_path",
  "document_path",
  "document_bytes",
  "announcement_id",
  "entry_id",
  "photo_thumb_path",
  "photo_width",
  "photo_height",
  "sort_order",
]);

const fieldLabels: Record<string, string> = {
  full_name: "Nombre",
  name: "Nombre",
  label: "Nombre",
  title: "Título",
  body: "Texto",
  email: "Correo",
  phone: "Teléfono",
  rut: "RUT",
  foreign_id: "Documento",
  role: "Perfil",
  active: "Activo",
  relation: "Relación con la vivienda",
  plate: "Patente",
  extra_plates: "Otras patentes",
  company: "Empresa",
  unit_id: "Vivienda",
  person_id: "Persona",
  author_id: "Autor",
  spot_id: "Estacionamiento",
  starts_at: "Desde",
  ends_at: "Hasta",
  starts_on: "Desde",
  ends_on: "Hasta",
  schedule: "Horario",
  cancelled_at: "Cancelada",
  cancelled_by: "Cancelada por",
  counts_toward_limit: "Cuenta para el límite",
  unidentified: "Sin identificar",
  description: "Descripción",
  first_name: "Nombre",
  last_name: "Apellido",
  kind: "Tipo",
  parking: "Dónde estaciona",
  entered_at: "Entrada",
  exited_at: "Salida",
  notes: "Notas",
  published_at: "Publicada",
  tag_id: "Etiqueta",
  inactive_note: "Nota de mantención",
  disabled_toggles: "Secciones apagadas",
  plan_toggles: "Módulos contratados",
  committee_responsible: "Responsable del comité",
  committee_position: "Cargo en el comité",
  committee_form: "Forma del cargo",
  directory_phone: "Celular en el directorio",
  enabled_toggles: "Opciones encendidas",
  link_url: "Enlace",
  location: "Lugar",
  exterior: "Casa exterior (da a la calle)",
  status: "Estado",
  approved: "Aprobada",
  review_note: "Nota de la administración",
  totp: "App de códigos",
  passkeys: "Passkeys",
  requested_by: "Pedida por",
  reviewed_at: "Revisada",
  reviewed_by: "Revisada por",
  removed_at: "Dada de baja",
  removed_by: "Dada de baja por",
  frequent_visitor_id: "Visita frecuente",
  authorized_by: "Autorizó",
  visit_on: "Día de la visita",
  skip_call: "Sin llamar a la casa",
  used_at: "Usada",
  frequent_visitors_per_unit: "Visitas frecuentes por vivienda",
  reservation_retention_months: "Plazo de las reservas (meses)",
  visitor_retention_months: "Plazo del registro de visitas (meses)",
  frequent_visitor_retention_months: "Plazo de las visitas frecuentes dadas de baja (meses)",
  audit_retention_months: "Plazo de la auditoría (meses)",
  inactive_person_retention_months: "Plazo de las personas dadas de baja (meses)",
  maintenance_photo_retention_months: "Plazo de las fotos de solicitudes cerradas (meses)",
  notification_retention_months: "Plazo de las notificaciones (meses)",
  parcel_retention_months: "Plazo de las encomiendas entregadas o cerradas (meses)",
  parcel_reminder_days: "Recordatorio de encomiendas (cada cuántos días)",
  parcel_admin_alert_days: "Aviso a la administración de encomiendas sin retirar (días)",
  privacy_controller_name: "Responsable de los datos",
  privacy_contact_email: "Correo para ejercer los derechos",
  recipient_id: "Destinatario",
  recipient_name: "Nombre del destinatario",
  for_holders: "El nombre no es de la casa",
  packages: "Paquetes",
  courier: "Empresa",
  courier_other: "Otra empresa",
  fragile: "Frágil",
  refrigerated: "Refrigerada",
  letter: "Carta certificada",
  important: "Importante",
  instruction: "Indicación a la caseta",
  received_at: "Recibida",
  received_concierge_id: "Conserje que la recibió",
  delivered_at: "Entregada",
  delivered_to_id: "La retiró",
  delivered_to_name: "Nombre de quien la retiró",
  delivered_concierge_id: "Conserje que la entregó",
  delivery_note: "Nota de la entrega",
  not_mine_at: 'Marcada "No es mío"',
  reminded_at: "Último recordatorio",
  admin_alerted_at: "Aviso a la administración",
  authorized_name: "Autorizado a retirarla",
  authorized_rut: "RUT del autorizado",
  authorized_foreign_id: "Documento del autorizado",
  closed_at: "Cerrada",
  close_reason: "Motivo del cierre",
  close_note: "Observación del cierre",
  expected_on: "Fecha en que se espera",
  deactivated_at: "Dada de baja el",
  entry_concierge_id: "Conserje del ingreso",
  exit_concierge_id: "Conserje de la salida",
  event_on: "Día",
  from_time: "Desde las",
  to_time: "Hasta las",
  visible_until: "Se muestra hasta",
  all_units: "Para todo el condominio",
  push: "Avisar al celular",
  resolved_at: "Cerrado",
  edited_at: "Corregido",
  occurred_at: "Hora",
  activity: "Actividad",
  response: "Respuesta",
  responded_at: "Respondido",
  responder_role: "Perfil de quien respondió",
  visible_days: "Días a la vista",
  responder_id: "Respondió",
  author_role: "Perfil del autor",
  concierge_id: "Conserje",
  document_name: "Documento",
  announcement_retention_months: "Plazo de los avisos (meses)",
  logbook_retention_months: "Plazo del libro de novedades (meses)",
  concierge_pin_length: "Largo del PIN de los conserjes",
  concierge_shift_times: "Horarios de cambio de turno",
  booth_term: "Nombre del personal de la caseta",
};

function moment(iso: string, context: AuditContext): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : formatMoment(date, context.now, context.locale, context.timeZone);
}

/** Un valor legible: nombres en vez de ids, fechas locales, Sí/No y "—" si está vacío. */
function formatValue(field: string, value: unknown, context: AuditContext, table?: string): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (Array.isArray(value)) {
    const names = field.endsWith("_toggles")
      ? value.map((key) => context.toggles.get(String(key)) ?? key)
      : field === "extra_plates"
        ? value.map((plate) => formatPlate(String(plate)))
        : value;
    return names.length ? names.join(", ") : "—";
  }
  if (typeof value === "object") return JSON.stringify(value);
  const raw = String(value);
  if (field.endsWith("concierge_id")) return context.concierges?.get(raw) ?? "Un conserje ya eliminado";
  if ((field === "role" || field === "author_role" || field === "responder_role") && isRole(raw))
    return roleLabels[raw];
  if (field === "booth_term" && isBoothTerm(raw)) return boothTermLabels[raw].label;
  if (field === "relation" && raw in relationLabels) return relationLabels[raw as UnitRelation];
  if (field === "relation" && raw in frequentRelationLabels)
    return frequentRelationLabels[raw as FrequentVisitorRelation];
  if (table === "concierges" && field === "status" && raw in conciergeStatusLabels)
    return conciergeStatusLabels[raw as ConciergeStatus];
  if (table === "parcels" && field === "status" && raw in parcelStatusLabels)
    return parcelStatusLabels[raw as ParcelStatus];
  if (field === "close_reason" && raw in closeReasonLabels) return closeReasonLabels[raw as ParcelCloseReason];
  if (field === "instruction" && raw in instructionLabels) return instructionLabels[raw as ParcelInstruction].label;
  if (field === "status" && raw in frequentStatusLabels) return frequentStatusLabels[raw as FrequentVisitorStatus];
  if ((table === "announcements" || table === "announcement_templates") && field === "kind" && isAnnouncementKind(raw))
    return announcementKindLabels[raw];
  if (table === "logbook_entries" && field === "kind" && isLogbookKind(raw)) return logbookKindLabels[raw];
  if (table === "logbook_entries" && field === "status" && isLogbookStatus(raw)) return logbookStatusLabels[raw];
  if (field === "kind" && raw in visitorKindLabels) return visitorKindLabels[raw as VisitorKind];
  if (field === "parking" && raw in visitorParkingLabels) return visitorParkingLabels[raw as VisitorParking];
  if (field === "schedule" && isPermitSchedule(raw)) return permitScheduleLabels[raw].label;
  if (field === "plate") return formatPlate(raw);
  if (field === "rut" || field === "authorized_rut") return formatRut(raw);
  if (field === "unit_id") return context.units.get(raw) ?? raw;
  if (field === "spot_id") return context.spots.get(raw) ?? raw;
  if (
    [
      "person_id",
      "author_id",
      "responder_id",
      "cancelled_by",
      "requested_by",
      "authorized_by",
      "reviewed_by",
      "removed_by",
      "recipient_id",
      "delivered_to_id",
    ].includes(field)
  )
    return context.people.get(raw) ?? raw;
  if (field.endsWith("_at")) return moment(raw, context);
  return raw;
}

export type AuditChange = { field: string; before?: string; after?: string };

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Qué cambió: en una edición, solo los campos distintos (antes → después); al agregar, lo que quedó;
 * al borrar, lo que había.
 */
export function auditChanges(entry: AuditEntry, context: AuditContext): AuditChange[] {
  const before = entry.oldData ?? {};
  const after = entry.newData ?? {};
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((field) => !hidden.has(field));
  return fields.flatMap((field): AuditChange[] => {
    const label = fieldLabels[field] ?? field;
    if (entry.action === "UPDATE") {
      return same(before[field], after[field])
        ? []
        : [
            {
              field: label,
              before: formatValue(field, before[field], context, entry.table),
              after: formatValue(field, after[field], context, entry.table),
            },
          ];
    }
    const value = entry.action === "INSERT" ? after[field] : before[field];
    if (value === null || value === undefined || value === "") return [];
    const shown = formatValue(field, value, context, entry.table);
    return [entry.action === "INSERT" ? { field: label, after: shown } : { field: label, before: shown }];
  });
}
