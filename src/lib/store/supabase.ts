import { petRow } from "./pet-row";
import { activeSite, activeSiteId } from "@/sites";
import { validateReservation, type ReservationError } from "@/lib/parking";
import { permitMessages } from "@/lib/work-permits";
import { compactBase64 } from "@/lib/certificates";
import { createSupabaseClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_PARCEL_SETTINGS } from "@/lib/parcels";
import { defaultRetention } from "@/lib/retention";
import { formatRut, normalizeRut } from "@/lib/rut";
import { can } from "@/lib/roles";
import {
  canViewSnapshot,
  INDICATOR_MONTHS,
  type IndicatorMetric,
  type IndicatorSnapshotMetric,
  type IndicatorMineMetric,
  type IndicatorUnitMetric,
} from "@/lib/indicators";
import { parseNotification } from "@/lib/app-notifications";
import type {
  AuditAction,
  CertificateDocument,
  CertificatePerson,
  Concierge,
  ConciergePasskeyRequest,
  ConciergePasskeyRequestStatus,
  FrequentVisitor,
  MaintenanceRequest,
  Parcel,
  ParcelCloseReason,
  ParcelInstruction,
  ParcelStatus,
  AuditEntry,
  ParkingReservation,
  Person,
  PersonInput,
  Announcement,
  LogbookEntry,
  LogbookKind,
  LogbookStatus,
  AnnouncementEdit,
  AnnouncementKind,
  Pet,
  PetSex,
  PetSize,
  PetSpecies,
  Resident,
  Unit,
  Vehicle,
  VisitorEntry,
  VisitorPass,
  WorkPermitSchedule,
  WallAuthor,
  WallComment,
  WallPost,
} from "@/types/content";
import type { Database } from "@/types/database";
import { conciergeName, DEFAULT_CONCIERGE_SETTINGS, isPinLength } from "@/lib/concierges";
import { DEFAULT_BOOTH_TERM, isBoothTerm } from "@/lib/booth-terms";
import {
  duplicateMessages,
  type ChangeResult,
  type ConciergeShiftResult,
  type DataStore,
  type NewPhoto,
} from "./types";

/**
 * Almacenamiento en Supabase. Cada consulta va con la sesión del usuario, así que RLS decide qué ve:
 * un vecino solo lee las reservas de su vivienda y el personal las de todos. Lo que la app filtra
 * aquí (condominio, vigentes) es para no traer de más, no por seguridad.
 */

const { config } = activeSite;
const communityId = activeSiteId;

type ReservationRow = Pick<
  Database["public"]["Tables"]["parking_reservations"]["Row"],
  | "id"
  | "spot_id"
  | "unit_id"
  | "person_id"
  | "starts_at"
  | "ends_at"
  | "created_at"
  | "cancelled_at"
  | "counts_toward_limit"
  | "permit_id"
>;

const RESERVATION_COLUMNS =
  "id, spot_id, unit_id, person_id, starts_at, ends_at, created_at, cancelled_at, counts_toward_limit, permit_id";

// * Postgres devuelve "2026-12-01 16:00:00+00"; la app trabaja con ISO en UTC ("…Z").
const iso = (value: string) => new Date(value).toISOString();

// * La base acepta solo "male" o "female" (o nada: el nombre neutro del cargo).
const toCommitteeForm = (value: string | null | undefined) =>
  value === "male" || value === "female" ? value : undefined;

function toReservation(row: ReservationRow): ParkingReservation {
  return {
    id: row.id,
    spotId: row.spot_id,
    unitId: row.unit_id,
    residentId: row.person_id ?? "",
    startsAt: iso(row.starts_at),
    endsAt: iso(row.ends_at),
    createdAt: iso(row.created_at),
    cancelledAt: row.cancelled_at ? iso(row.cancelled_at) : undefined,
    ...(row.counts_toward_limit ? {} : { countsTowardLimit: false }),
    ...(row.permit_id && { permitId: row.permit_id }),
  };
}

type VisitorRow = Pick<
  Database["public"]["Tables"]["visitor_entries"]["Row"],
  | "id"
  | "unit_id"
  | "kind"
  | "unidentified"
  | "description"
  | "first_name"
  | "last_name"
  | "rut"
  | "foreign_id"
  | "phone"
  | "plate"
  | "parking"
  | "spot_id"
  | "reservation_id"
  | "entered_at"
  | "exited_at"
  | "notes"
  | "frequent_visitor_id"
  | "visitor_pass_id"
  | "company"
  | "entry_concierge_id"
  | "exit_concierge_id"
>;

const VISITOR_COLUMNS =
  "id, unit_id, kind, unidentified, description, first_name, last_name, rut, foreign_id, phone, plate, parking, spot_id, reservation_id, entered_at, exited_at, notes, frequent_visitor_id, visitor_pass_id, company, entry_concierge_id, exit_concierge_id";

function toVisitorEntry(row: VisitorRow): VisitorEntry {
  return {
    id: row.id,
    unitId: row.unit_id,
    kind: row.kind,
    ...(row.unidentified && { unidentified: true }),
    firstName: row.first_name ?? undefined,
    lastName: row.last_name ?? undefined,
    description: row.description ?? undefined,
    rut: row.rut ?? undefined,
    foreignId: row.foreign_id ?? undefined,
    phone: row.phone ?? undefined,
    plate: row.plate ?? undefined,
    parking: row.parking,
    spotId: row.spot_id ?? undefined,
    reservationId: row.reservation_id ?? undefined,
    enteredAt: iso(row.entered_at),
    exitedAt: row.exited_at ? iso(row.exited_at) : undefined,
    notes: row.notes ?? undefined,
    frequentVisitorId: row.frequent_visitor_id ?? undefined,
    visitorPassId: row.visitor_pass_id ?? undefined,
    company: row.company ?? undefined,
    entryConciergeId: row.entry_concierge_id ?? undefined,
    exitConciergeId: row.exit_concierge_id ?? undefined,
  };
}

/**
 * Error de un permiso por obra → mensaje. Las funciones de la base ya lo traen en español; 23P01: el estacionamiento
 * ya está reservado en alguno de esos horarios.
 */
function permitError(what: string, error: { code?: string; message: string }): ChangeResult {
  if (error.code === "23P01") return { ok: false, message: permitMessages.taken };
  if (error.code === "23514" && !error.message.includes("violates check")) return { ok: false, message: error.message };
  return changeError(what, error);
}

const PASS_COLUMNS =
  "id, unit_id, authorized_by, visit_on, first_name, last_name, rut, foreign_id, company, plate, extra_plates, phone, skip_call, used_at, cancelled_at";

type PassRow = Omit<
  Database["public"]["Tables"]["visitor_passes"]["Row"],
  "community_id" | "created_at" | "created_by" | "updated_at" | "updated_by"
>;

function toVisitorPass(row: PassRow): VisitorPass {
  return {
    id: row.id,
    unitId: row.unit_id,
    authorizedBy: row.authorized_by ?? undefined,
    visitOn: row.visit_on,
    firstName: row.first_name,
    lastName: row.last_name,
    rut: row.rut ?? undefined,
    foreignId: row.foreign_id ?? undefined,
    company: row.company ?? undefined,
    plate: row.plate ?? undefined,
    ...(row.company && { extraPlates: row.extra_plates }),
    phone: row.phone ?? undefined,
    skipCall: row.skip_call,
    usedAt: row.used_at ? iso(row.used_at) : undefined,
    cancelledAt: row.cancelled_at ? iso(row.cancelled_at) : undefined,
  };
}

const FREQUENT_COLUMNS =
  "id, unit_id, first_name, last_name, rut, foreign_id, relation, status, requested_by, created_at, reviewed_at, review_note, frequent_visitor_plates (id, plate, approved)";

type FrequentRow = Database["public"]["Tables"]["frequent_visitors"]["Row"] & {
  frequent_visitor_plates: { id: string; plate: string; approved: boolean }[];
};

function toFrequentVisitor(
  row: Pick<
    FrequentRow,
    | "id"
    | "unit_id"
    | "first_name"
    | "last_name"
    | "rut"
    | "foreign_id"
    | "relation"
    | "status"
    | "requested_by"
    | "created_at"
    | "reviewed_at"
    | "review_note"
    | "frequent_visitor_plates"
  >,
): FrequentVisitor {
  return {
    id: row.id,
    unitId: row.unit_id,
    firstName: row.first_name,
    lastName: row.last_name,
    rut: row.rut ?? undefined,
    foreignId: row.foreign_id ?? undefined,
    relation: row.relation ?? undefined,
    status: row.status,
    plates: row.frequent_visitor_plates
      .map(({ id, plate, approved }) => ({ id, plate, approved }))
      .toSorted((a, b) => a.plate.localeCompare(b.plate)),
    requestedBy: row.requested_by ?? undefined,
    createdAt: iso(row.created_at),
    reviewedAt: row.reviewed_at ? iso(row.reviewed_at) : undefined,
    reviewNote: row.review_note ?? undefined,
  };
}

/**
 * Error de un cambio en el libro de visitas frecuentes o en el acceso previo → mensaje. Las funciones de la base ya traen el
 * mensaje en español (quién pide, límite, ya no existe); los de RLS y los repetidos, no.
 */
function frequentError(what: string, error: { code?: string; message: string }): ChangeResult {
  if (error.code === "23505")
    return {
      ok: false,
      message: error.message.includes("plates")
        ? "Esa patente ya está en la visita frecuente."
        : error.message.includes("visitor_passes")
          ? duplicateMessages.visitorPass
          : duplicateMessages.frequentVisitor,
    };
  if ((error.code === "42501" || error.code === "23514") && !/row-level security|violates check/.test(error.message))
    return { ok: false, message: error.message };
  return changeError(what, error);
}

const WALL_BUCKET = "wall";
const MAINTENANCE_BUCKET = "maintenance";
const PETS_BUCKET = "pets";
const PARCELS_BUCKET = "parcels";
const ANNOUNCEMENTS_BUCKET = "announcements";
const LOGBOOK_BUCKET = "logbook";
const extensions = { "image/webp": "webp", "image/jpeg": "jpg" } as const;

type Supabase = Awaited<ReturnType<typeof createSupabaseClient>>;

/**
 * Sube una foto y su miniatura a `<community>/<folder>/<id>.<ext>` (`<id>.thumb.<ext>`) y guarda su fila con
 * `insertRow`. Si algo falla a medio camino, borra lo ya subido: sin su fila, los archivos quedarían huérfanos
 * en el bucket (si ni eso se puede, el cron los barre: `orphan_photo_files()`).
 */
async function storePhoto(
  supabase: Supabase,
  bucket: string,
  folder: string,
  photo: NewPhoto,
  insertRow: (paths: { path: string; thumbPath: string | null }) => PromiseLike<{ error: { message: string } | null }>,
): Promise<void> {
  const base = `${communityId}/${folder}/${crypto.randomUUID()}`;
  const path = `${base}.${extensions[photo.type]}`;
  const thumbPath = photo.thumb ? `${base}.thumb.${extensions[photo.thumb.type]}` : null;
  const uploaded: string[] = [];
  const undo = () => (uploaded.length ? supabase.storage.from(bucket).remove(uploaded) : null);

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(path, photo.bytes, { contentType: photo.type, upsert: false });
  if (uploadError) fail("subir la foto", uploadError);
  uploaded.push(path);
  if (photo.thumb && thumbPath) {
    const { error: thumbError } = await supabase.storage
      .from(bucket)
      .upload(thumbPath, photo.thumb.bytes, { contentType: photo.thumb.type, upsert: false });
    if (thumbError) {
      await undo();
      fail("subir la miniatura", thumbError);
    }
    uploaded.push(thumbPath);
  }
  const { error } = await insertRow({ path, thumbPath });
  if (error) {
    await undo();
    fail("guardar la foto", error);
  }
}

/** Archivos de unas fotos (la principal y, si tiene, la miniatura). */
const photoFiles = (rows: { storage_path: string; thumb_path: string | null }[]) =>
  rows.flatMap((row) => (row.thumb_path ? [row.storage_path, row.thumb_path] : [row.storage_path]));

/**
 * Borra los archivos de fotos cuyas filas ya se borraron. Si falla, no se informa como error a la persona (la foto
 * ya no se ve): el cron barre los archivos sin fila (`orphan_photo_files()`).
 */
async function removePhotoFiles(supabase: Supabase, bucket: string, paths: string[]) {
  if (!paths.length) return;
  const { error } = await supabase.storage.from(bucket).remove(paths);
  if (error)
    console.error(`No se pudieron borrar ${paths.length} archivos de fotos; los barrerá el cron.`, error.message);
}

// * Un solo literal (no concatenado): así supabase-js deduce el tipo de cada fila.
const MAINTENANCE_COLUMNS =
  "id, title, description, category, priority, scope, unit_id, status, assignee, created_at, started_at, resolved_at, confirmed_at, confirmed_by_reporter, photos_purged_at, maintenance_photos(id, width, height, sort_order, kind)";
const MAINTENANCE_DETAIL_COLUMNS =
  `${MAINTENANCE_COLUMNS}, maintenance_updates(id, status, note, author_name, created_at), maintenance_costs(provider, amount), maintenance_comments(id, body, author_name, created_at)` as const;

type MaintenanceRow = Pick<
  Database["public"]["Tables"]["maintenance_requests"]["Row"],
  | "id"
  | "title"
  | "description"
  | "category"
  | "priority"
  | "scope"
  | "unit_id"
  | "status"
  | "assignee"
  | "created_at"
  | "started_at"
  | "resolved_at"
  | "confirmed_at"
  | "confirmed_by_reporter"
  | "photos_purged_at"
> & {
  maintenance_photos: { id: string; width: number; height: number; sort_order: number; kind: string }[];
};

/** Lo que la base entrega aparte (maintenance_viewer_info): quién la reportó, si mira esa persona o la gestión. */
type MaintenanceViewerInfo = { reporterId?: string; supportCount: number; supportedByMe: boolean };

/**
 * ! RLS no oculta columnas: quién reportó y quién apoya ya no se leen de la tabla (los cruzaría con su nombre en
 * ! el muro). maintenance_viewer_info() los entrega solo a quien corresponde.
 */
async function maintenanceViewerInfo(supabase: Supabase, ids: string[]) {
  const info = new Map<string, MaintenanceViewerInfo>();
  if (!ids.length) return info;
  const { data, error } = await supabase.rpc("maintenance_viewer_info", { p_ids: ids });
  if (error) fail("leer los apoyos de las solicitudes", error);
  for (const row of data)
    info.set(row.request_id, {
      reporterId: row.reporter_id ?? undefined,
      supportCount: row.support_count,
      supportedByMe: row.supported_by_me,
    });
  return info;
}

function toMaintenance(row: MaintenanceRow, info?: MaintenanceViewerInfo): MaintenanceRequest {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    priority: row.priority,
    scope: row.scope,
    unitId: row.unit_id ?? undefined,
    reporterId: info?.reporterId,
    status: row.status,
    assignee: row.assignee ?? undefined,
    createdAt: iso(row.created_at),
    startedAt: row.started_at ? iso(row.started_at) : undefined,
    resolvedAt: row.resolved_at ? iso(row.resolved_at) : undefined,
    photosPurgedAt: row.photos_purged_at ? iso(row.photos_purged_at) : undefined,
    confirmedAt: row.confirmed_at ? iso(row.confirmed_at) : undefined,
    confirmedByReporter: row.confirmed_by_reporter ?? undefined,
    photos: row.maintenance_photos
      .toSorted((a, b) => a.sort_order - b.sort_order)
      .map(({ id, width, height, sort_order, kind }) => ({
        id,
        width,
        height,
        sortOrder: sort_order,
        kind: kind === "resolution" ? "resolution" : "report",
      })),
    updates: [],
    comments: [],
    supportCount: info?.supportCount ?? 0,
    supportedByMe: info?.supportedByMe ?? false,
  };
}

/** Quién escribió cada pregunta: el id solo si fue quien mira o si gestiona; si fue quien reportó, siempre. */
async function maintenanceCommentAuthors(supabase: Supabase, requestId: string) {
  const authors = new Map<string, { authorId?: string; byReporter: boolean }>();
  const { data, error } = await supabase.rpc("maintenance_comment_authors", { p_request_id: requestId });
  if (error) fail("leer quién escribió las preguntas", error);
  for (const row of data)
    authors.set(row.comment_id, { authorId: row.author_id ?? undefined, byReporter: row.by_reporter });
  return authors;
}

/** Nombre y correo de quien reportó: la función solo responde a la gestión (al resto, nada). */
async function maintenanceReporter(supabase: Supabase, requestId: string) {
  const { data, error } = await supabase.rpc("maintenance_reporter", { p_id: requestId });
  if (error) fail("leer quién reportó la solicitud", error);
  const [reporter] = data ?? [];
  return reporter ?? null;
}

/**
 * Descarga una foto ya autorizada (su fila se leyó con RLS). Con `thumb`, su miniatura; las fotos subidas antes de
 * las miniaturas no la tienen y se usa la principal.
 */
async function downloadPhoto(
  supabase: Supabase,
  bucket: string,
  row: { storage_path: string; thumb_path: string | null },
  thumb = false,
) {
  const path = thumb && row.thumb_path ? row.thumb_path : row.storage_path;
  const { data: file } = await supabase.storage.from(bucket).download(path);
  if (!file) return null;
  return { bytes: new Uint8Array(await file.arrayBuffer()), type: path.endsWith(".jpg") ? "image/jpeg" : "image/webp" };
}

const LOGBOOK_COLUMNS =
  "id, kind, occurred_at, activity, notes, unit_id, status, response, responded_at, responder_role, author_id, author_role, concierge_id, created_at, edited_at, logbook_entry_versions(activity, notes, unit_id, replaced_at), logbook_photos(id, width, height, sort_order)";

type LogbookRow = Pick<
  Database["public"]["Tables"]["logbook_entries"]["Row"],
  | "id"
  | "kind"
  | "occurred_at"
  | "activity"
  | "notes"
  | "unit_id"
  | "status"
  | "response"
  | "responded_at"
  | "responder_role"
  | "author_id"
  | "author_role"
  | "concierge_id"
  | "created_at"
  | "edited_at"
> & {
  logbook_entry_versions: { activity: string; notes: string; unit_id: string | null; replaced_at: string }[];
  logbook_photos: { id: string; width: number; height: number; sort_order: number }[];
};

function toLogbookEntry(row: LogbookRow): LogbookEntry {
  return {
    id: row.id,
    kind: row.kind as LogbookKind,
    occurredAt: row.occurred_at,
    activity: row.activity,
    notes: row.notes,
    unitId: row.unit_id,
    status: row.status as LogbookStatus | null,
    response: row.response,
    respondedAt: row.responded_at,
    responderRole: row.responder_role,
    authorId: row.author_id,
    authorRole: row.author_role,
    conciergeId: row.concierge_id,
    createdAt: row.created_at,
    editedAt: row.edited_at,
    versions: row.logbook_entry_versions
      .map((version) => ({
        activity: version.activity,
        notes: version.notes,
        unitId: version.unit_id,
        replacedAt: version.replaced_at,
      }))
      .toSorted((a, b) => a.replacedAt.localeCompare(b.replacedAt)),
    photos: row.logbook_photos
      .map((photo) => ({ id: photo.id, width: photo.width, height: photo.height, sortOrder: photo.sort_order }))
      .toSorted((a, b) => a.sortOrder - b.sortOrder),
  };
}

const ANNOUNCEMENT_COLUMNS =
  "id, kind, title, body, event_on, from_time, to_time, visible_until, push, published_at, resolved_at, edited_at, author_id, author_role, concierge_id, document_name, document_bytes, announcement_units(unit_id), announcement_photos(id, width, height, sort_order), announcement_reads(person_id)";

type AnnouncementRow = Pick<
  Database["public"]["Tables"]["announcements"]["Row"],
  | "id"
  | "kind"
  | "title"
  | "body"
  | "event_on"
  | "from_time"
  | "to_time"
  | "visible_until"
  | "push"
  | "published_at"
  | "resolved_at"
  | "edited_at"
  | "author_id"
  | "author_role"
  | "concierge_id"
  | "document_name"
  | "document_bytes"
> & {
  announcement_units: { unit_id: string }[];
  announcement_photos: { id: string; width: number; height: number; sort_order: number }[];
  announcement_reads: { person_id: string }[];
};

const toAnnouncement = (row: AnnouncementRow): Announcement => ({
  id: row.id,
  kind: row.kind as AnnouncementKind,
  title: row.title,
  body: row.body,
  eventOn: row.event_on ?? undefined,
  // * "10:00:00" → "10:00".
  fromTime: row.from_time?.slice(0, 5),
  toTime: row.to_time?.slice(0, 5),
  visibleUntil: row.visible_until,
  unitIds: row.announcement_units.map((unit) => unit.unit_id),
  push: row.push,
  authorRole: row.author_role,
  authorId: row.author_id ?? undefined,
  conciergeId: row.concierge_id ?? undefined,
  photos: row.announcement_photos
    .toSorted((a, b) => a.sort_order - b.sort_order)
    .map(({ id, width, height, sort_order }) => ({ id, width, height, sortOrder: sort_order })),
  document:
    row.document_name && row.document_bytes ? { name: row.document_name, bytes: row.document_bytes } : undefined,
  publishedAt: iso(row.published_at ?? new Date(0).toISOString()),
  resolvedAt: row.resolved_at ? iso(row.resolved_at) : undefined,
  editedAt: row.edited_at ? iso(row.edited_at) : undefined,
  // * RLS entrega solo las lecturas propias.
  read: row.announcement_reads.length > 0,
});

const PARCEL_COLUMNS =
  "id, unit_id, recipient_id, recipient_name, for_holders, packages, courier, courier_other, description, fragile, refrigerated, letter, important, photo_width, photo_height, status, received_at, received_concierge_id, not_mine_at, authorized_name, authorized_rut, authorized_foreign_id, delivered_at, delivered_to_id, delivered_to_name, delivered_concierge_id, delivery_note, closed_at, close_reason, close_note";

type ParcelRow = Pick<
  Database["public"]["Tables"]["parcels"]["Row"],
  | "id"
  | "unit_id"
  | "recipient_id"
  | "recipient_name"
  | "for_holders"
  | "packages"
  | "courier"
  | "courier_other"
  | "description"
  | "fragile"
  | "refrigerated"
  | "letter"
  | "important"
  | "photo_width"
  | "photo_height"
  | "status"
  | "received_at"
  | "received_concierge_id"
  | "not_mine_at"
  | "authorized_name"
  | "authorized_rut"
  | "authorized_foreign_id"
  | "delivered_at"
  | "delivered_to_id"
  | "delivered_to_name"
  | "delivered_concierge_id"
  | "delivery_note"
  | "closed_at"
  | "close_reason"
  | "close_note"
>;

const toParcel = (row: ParcelRow): Parcel => ({
  id: row.id,
  unitId: row.unit_id,
  recipientId: row.recipient_id ?? undefined,
  recipientName: row.recipient_name,
  forHolders: row.for_holders,
  packages: row.packages,
  courier: row.courier,
  courierOther: row.courier_other ?? undefined,
  description: row.description ?? undefined,
  fragile: row.fragile,
  refrigerated: row.refrigerated,
  letter: row.letter,
  important: row.important,
  photo: row.photo_width && row.photo_height ? { width: row.photo_width, height: row.photo_height } : undefined,
  status: row.status as ParcelStatus,
  receivedAt: iso(row.received_at),
  receivedConciergeId: row.received_concierge_id ?? undefined,
  notMineAt: row.not_mine_at ? iso(row.not_mine_at) : undefined,
  authorized: row.authorized_name
    ? {
        name: row.authorized_name,
        rut: row.authorized_rut ?? undefined,
        foreignId: row.authorized_foreign_id ?? undefined,
      }
    : undefined,
  deliveredAt: row.delivered_at ? iso(row.delivered_at) : undefined,
  deliveredToId: row.delivered_to_id ?? undefined,
  deliveredToName: row.delivered_to_name ?? undefined,
  deliveredConciergeId: row.delivered_concierge_id ?? undefined,
  deliveryNote: row.delivery_note ?? undefined,
  closedAt: row.closed_at ? iso(row.closed_at) : undefined,
  closeReason: (row.close_reason as ParcelCloseReason | null) ?? undefined,
  closeNote: row.close_note ?? undefined,
});

/** Argumento sin valor: los tipos generados no dicen que la función acepta null. */
const orNull = (value: string | undefined) => (value ?? null) as string;

const PET_COLUMNS =
  "id, unit_id, name, species, species_other, sex, size, color, breed, birth_month, national_registry, chip, last_vaccine_on, active, lost_at, lost_note, lost_contact_name, lost_contact_phone, created_at, pet_photos(id, width, height, sort_order)";

type PetRow = Pick<
  Database["public"]["Tables"]["pets"]["Row"],
  | "id"
  | "unit_id"
  | "name"
  | "species"
  | "species_other"
  | "sex"
  | "size"
  | "color"
  | "breed"
  | "birth_month"
  | "national_registry"
  | "chip"
  | "last_vaccine_on"
  | "active"
  | "lost_at"
  | "lost_note"
  | "lost_contact_name"
  | "lost_contact_phone"
  | "created_at"
> & { pet_photos: { id: string; width: number; height: number; sort_order: number }[] };

const toPet = (row: PetRow): Pet => ({
  id: row.id,
  unitId: row.unit_id,
  name: row.name,
  species: row.species as PetSpecies,
  speciesOther: row.species_other ?? undefined,
  sex: (row.sex as PetSex | null) ?? undefined,
  size: (row.size as PetSize | null) ?? undefined,
  color: row.color ?? undefined,
  breed: row.breed ?? undefined,
  // * La base guarda el primer día del mes ("2023-05-01"); la app, "2023-05".
  birthMonth: row.birth_month?.slice(0, 7),
  nationalRegistry: row.national_registry ?? undefined,
  chip: row.chip ?? undefined,
  lastVaccineOn: row.last_vaccine_on ?? undefined,
  active: row.active,
  lostAt: row.lost_at ?? undefined,
  lostNote: row.lost_note ?? undefined,
  lostContactName: row.lost_contact_name ?? undefined,
  lostContactPhone: row.lost_contact_phone ?? undefined,
  createdAt: row.created_at,
  photos: row.pet_photos
    .map((photo) => ({ id: photo.id, width: photo.width, height: photo.height, sortOrder: photo.sort_order }))
    .toSorted((a, b) => a.sortOrder - b.sortOrder),
});

type AuthorRow = {
  author_id: string | null;
  author_name: string;
  author_role: Database["public"]["Enums"]["app_role"];
  author_unit_label: string | null;
};

const toAuthor = (row: AuthorRow): WallAuthor => ({
  id: row.author_id ?? "",
  name: row.author_name,
  role: row.author_role,
  unitLabel: row.author_unit_label ?? undefined,
});

const POST_COLUMNS =
  "id, author_id, author_name, author_role, author_unit_label, title, body, tag_id, published_at, " +
  "wall_photos(id, width, height, sort_order), " +
  "wall_comments(id, post_id, author_id, author_name, author_role, author_unit_label, body, created_at)";

type PostRow = AuthorRow & {
  id: string;
  title: string;
  body: string;
  tag_id: string | null;
  published_at: string;
  wall_photos: { id: string; width: number; height: number; sort_order: number }[];
  wall_comments: (AuthorRow & { id: string; post_id: string; body: string; created_at: string })[];
};

/** Agrega a las publicaciones sus me gusta (cuántos y si le gustan a quien mira). */
async function withLikes(
  supabase: Awaited<ReturnType<typeof createSupabaseClient>>,
  posts: PostRow[],
  viewerId: string,
): Promise<WallPost[]> {
  const ids = posts.map((post) => post.id);
  const { data: likes, error } = ids.length
    ? await supabase.from("wall_likes").select("post_id, person_id").in("post_id", ids)
    : { data: [], error: null };
  if (error) fail("leer los me gusta", error);
  return posts.map((post) => ({
    id: post.id,
    author: toAuthor(post),
    title: post.title,
    body: post.body,
    tagId: post.tag_id ?? undefined,
    publishedAt: iso(post.published_at),
    photos: post.wall_photos
      .toSorted((a, b) => a.sort_order - b.sort_order)
      .map(({ id, width, height, sort_order }) => ({ id, width, height, sortOrder: sort_order })),
    likeCount: likes.filter((like) => like.post_id === post.id).length,
    likedByMe: likes.some((like) => like.post_id === post.id && like.person_id === viewerId),
    comments: post.wall_comments
      .map((c): WallComment => ({
        id: c.id,
        postId: c.post_id,
        author: toAuthor(c),
        body: c.body,
        createdAt: iso(c.created_at),
      }))
      .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt)),
  }));
}

const byLabel = (a: Unit, b: Unit) => a.label.localeCompare(b.label, config.locale, { numeric: true });

function fail(what: string, error: { message: string }): never {
  throw new Error(`No se pudo ${what}: ${error.message}`);
}

const notAllowed: ChangeResult = { ok: false, message: "No se encontró o no tienes permiso para cambiarlo." };

function personRow(input: PersonInput) {
  return {
    full_name: input.name,
    email: input.email ?? null,
    phone: input.phone ?? null,
    rut: input.rut ?? null,
    foreign_id: input.foreignId ?? null,
    role: input.role,
  };
}

/**
 * Error de un cambio de vecinos → mensaje para la administración. Los datos repetidos y los permisos
 * se informan; lo inesperado se lanza (lo registra el servidor).
 * * Los 42501 del trigger guard_people_changes ya traen un mensaje en español; los de RLS, no.
 */
function changeError(what: string, error: { code?: string; message: string }): ChangeResult {
  if (error.code === "23505") {
    const field = (["email", "foreign_id", "rut", "plate"] as const).find((name) => error.message.includes(name));
    return { ok: false, message: field ? duplicateMessages[field] : duplicateMessages.membership };
  }
  if (error.code === "42501") {
    return {
      ok: false,
      message: error.message.includes("row-level security") ? `No tienes permiso para ${what}.` : error.message,
    };
  }
  // * P0002: la función no encontró el registro (otra persona lo borró); 22P02: un id que no es uuid.
  if (error.code === "P0002" || error.code === "22P02")
    return { ok: false, message: "Ya no existe. Recarga la página." };
  fail(what, error);
}

/**
 * Las personas de un certificado tal como las copió la base. Su RUT viene sin puntos ("RUT 12345678-5"): se muestra
 * como en el resto de la app.
 */
/** Lo que entregan la emisión y la nueva descarga, como lo usa el PDF. */
function certificateDocumentFrom(data: {
  id: string;
  folio: number;
  code: string;
  unit_label: string;
  people: unknown;
  purpose: string | null;
  issued_at: string;
  expires_at: string;
  community_name: string;
  community_rut: string;
  address: string;
  commune: string;
  company_name: string;
  company_rut: string;
  representative_name: string;
  representative_rut: string;
  validity_days: number;
  signature_base64: string;
  signature_width: number;
  signature_height: number;
  logo_base64: string | null;
  logo_width: number | null;
  logo_height: number | null;
}): CertificateDocument {
  return {
    id: data.id,
    folio: data.folio,
    code: data.code,
    unitLabel: data.unit_label,
    people: certificatePeople(data.people),
    purpose: data.purpose,
    requestedBy: null,
    issuedAt: data.issued_at,
    expiresAt: data.expires_at,
    communityName: data.community_name,
    issuer: {
      communityRut: data.community_rut,
      address: data.address,
      commune: data.commune,
      companyName: data.company_name,
      companyRut: data.company_rut,
      representativeName: data.representative_name,
      representativeRut: data.representative_rut,
      validityDays: data.validity_days,
    },
    // * encode(…, 'base64') de Postgres corta el texto en líneas de 76 caracteres.
    signature: {
      pngBase64: compactBase64(data.signature_base64),
      width: data.signature_width,
      height: data.signature_height,
    },
    logo:
      data.logo_base64 && data.logo_width && data.logo_height
        ? { pngBase64: compactBase64(data.logo_base64), width: data.logo_width, height: data.logo_height }
        : null,
  };
}

function certificatePeople(raw: unknown): CertificatePerson[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const { name, document } = item as { name?: unknown; document?: unknown };
    if (typeof name !== "string") return [];
    const rut = typeof document === "string" && document.startsWith("RUT ") ? normalizeRut(document.slice(4)) : null;
    return [{ name, document: rut ? `RUT ${formatRut(rut)}` : typeof document === "string" ? document : null }];
  });
}

/** El modo mantención: la base explica cada rechazo (permiso, fechas, ya hay una, ya terminó). */
function downtimeError(what: string, error: { code?: string; message: string }): ChangeResult {
  if (error.code && ["42501", "22023", "23505", "P0002"].includes(error.code))
    return { ok: false, message: error.message };
  fail(what, error);
}

/**
 * Contenido de un aviso como argumentos de create_announcement() y update_announcement().
 * * Los tipos generados no saben que un argumento admite null: un aviso puede no tener fecha ni horas.
 */
const announcementArgs = (input: AnnouncementEdit) => ({
  p_title: input.title,
  p_body: input.body,
  p_event_on: (input.eventOn ?? null) as string,
  p_from_time: (input.fromTime ?? null) as string,
  p_to_time: (input.toTime ?? null) as string,
  p_visible_until: input.visibleUntil,
});

const rejected: ReservationError = {
  code: "rejected",
  message: "No se pudo reservar: el estacionamiento no está disponible o tu vivienda no puede reservar.",
};

export const supabaseStore: DataStore = {
  async getUnits() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("units").select("id, label, exterior").eq("community_id", communityId);
    if (error) fail("leer las viviendas", error);
    return data.toSorted(byLabel);
  },

  async getUnit(id) {
    const supabase = await createSupabaseClient();
    // * Un id que no es uuid (cookie vieja o manipulada) da error: se trata como "no existe".
    const { data } = await supabase.from("units").select("id, label, exterior").eq("id", id).maybeSingle();
    return data ?? undefined;
  },

  async setUnitExterior(unitId, exterior) {
    const supabase = await createSupabaseClient();
    // * RLS ("administración gestiona viviendas"): a otro perfil no le actualiza ninguna fila.
    const { data, error } = await supabase.from("units").update({ exterior }).eq("id", unitId).select("id");
    if (error) return changeError("cambiar la ubicación de la vivienda", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async getResidents() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("people")
      .select("id, full_name, email, role, unit_members(unit_id)")
      .eq("community_id", communityId);
    if (error) fail("leer los residentes", error);
    return data.map((person): Resident => ({
      id: person.id,
      name: person.full_name,
      email: person.email ?? "",
      unitId: person.unit_members[0]?.unit_id,
      role: person.role,
    }));
  },

  async getPeople() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("people")
      .select(
        "id, full_name, email, phone, rut, foreign_id, role, active, committee_responsible, committee_position, committee_form, directory_phone, unit_members(unit_id, relation)",
      )
      .eq("community_id", communityId);
    if (error) fail("leer las personas", error);
    return data.map((person): Person => ({
      id: person.id,
      name: person.full_name,
      email: person.email ?? undefined,
      phone: person.phone ?? undefined,
      rut: person.rut ?? undefined,
      foreignId: person.foreign_id ?? undefined,
      role: person.role,
      active: person.active,
      committeeResponsible: person.committee_responsible,
      committeePosition: person.committee_position ?? undefined,
      committeeForm: toCommitteeForm(person.committee_form),
      directoryPhone: person.directory_phone,
      memberships: person.unit_members.map((m) => ({ unitId: m.unit_id, relation: m.relation })),
    }));
  },

  async getVehicles(options) {
    const supabase = await createSupabaseClient();
    let query = supabase.from("vehicles").select("id, unit_id, plate").eq("community_id", communityId);
    if (options?.unitId) query = query.eq("unit_id", options.unitId);
    const { data, error } = await query;
    if (error) fail("leer las patentes", error);
    return data.map((vehicle): Vehicle => ({ id: vehicle.id, unitId: vehicle.unit_id, plate: vehicle.plate }));
  },

  async createPerson(input, membership) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("people")
      .insert({ community_id: communityId, ...personRow(input) })
      .select("id")
      .single();
    if (error) return changeError("agregar a la persona", error);
    if (!membership) return { ok: true, id: data.id };
    const linked = await this.setMembership(data.id, membership);
    if (!linked.ok) {
      // * Sin vivienda quedaría suelta: se deshace para que se pueda reintentar.
      await supabase.from("people").delete().eq("id", data.id);
      return linked;
    }
    return { ok: true, id: data.id };
  },

  async updatePerson(personId, input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("people").update(personRow(input)).eq("id", personId).select("id");
    if (error) return changeError("guardar los datos", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async getOwnPhone(personId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("people").select("phone").eq("id", personId).maybeSingle();
    if (error) fail("leer tu celular", error);
    return data?.phone ?? undefined;
  },

  async updateOwnPhone(_personId, phone) {
    // * La base cambia solo el celular de quien llama (la persona no puede editar su fila).
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("update_own_phone", { p_phone: phone });
    return error ? changeError("guardar tu celular", error) : { ok: true };
  },

  async getOwnDirectorySettings(personId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("people")
      .select("directory_phone, committee_position, committee_form")
      .eq("id", personId)
      .maybeSingle();
    if (error) fail("leer cómo sales en el directorio", error);
    return {
      showPhone: Boolean(data?.directory_phone),
      position: data?.committee_position ?? undefined,
      form: toCommitteeForm(data?.committee_form),
    };
  },

  async setOwnCommitteeForm(_personId, form) {
    // * Como set_own_directory_phone(): la base cambia solo la fila de quien llama.
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_own_committee_form", { p_form: form ?? "" });
    return error ? changeError("guardar cómo apareces en el directorio", error) : { ok: true };
  },

  async setOwnDirectoryPhone(_personId, visible) {
    // * Como update_own_phone(): la base cambia solo la fila de quien llama.
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_own_directory_phone", { p_visible: visible });
    return error ? changeError("guardar tu celular en el directorio", error) : { ok: true };
  },

  async setPersonActive(personId, active) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("people").update({ active }).eq("id", personId).select("id");
    if (error) return changeError(active ? "reactivar a la persona" : "dar de baja a la persona", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async getBlockedPeople() {
    const supabase = await createSupabaseClient();
    // * RLS: solo el super administrador lee la tabla; al resto le llega vacía.
    const { data, error } = await supabase.from("blocked_people").select("person_id").eq("community_id", communityId);
    if (error) fail("leer las personas bloqueadas", error);
    return data.map((row) => row.person_id);
  },

  async isBlocked() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("current_person_blocked");
    if (error) fail("revisar si tu cuenta está bloqueada", error);
    return data;
  },

  async setPersonBlocked(personId, blocked) {
    const supabase = await createSupabaseClient();
    if (blocked) {
      const { error } = await supabase
        .from("blocked_people")
        .insert({ community_id: communityId, person_id: personId });
      // * Ya estaba bloqueada (dos toques o dos pestañas): el resultado es el mismo.
      if (error?.code === "23505") return { ok: true };
      return error ? changeError("bloquear a la persona", error) : { ok: true };
    }
    const { data, error } = await supabase.from("blocked_people").delete().eq("person_id", personId).select("id");
    if (error) return changeError("desbloquear a la persona", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async setMembership(personId, membership) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("unit_members").upsert({
      community_id: communityId,
      person_id: personId,
      unit_id: membership.unitId,
      relation: membership.relation,
    });
    return error ? changeError("guardar la vivienda", error) : { ok: true };
  },

  async removeMembership(personId, unitId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("unit_members")
      .delete()
      .eq("person_id", personId)
      .eq("unit_id", unitId)
      .select("person_id");
    if (error) return changeError("quitar a la persona de la vivienda", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async movePerson(personId, move) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("move_person", {
      p_person_id: personId,
      p_from_unit: move.fromUnitId,
      p_to_unit: move.toUnitId,
      p_vehicle_ids: move.vehicleIds,
      p_relation: move.relation,
      p_frequent_visitor_ids: move.frequentVisitorIds,
    });
    return error ? frequentError("cambiar de vivienda", error) : { ok: true };
  },

  async getLastSignIns() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("people_last_sign_in");
    if (error) fail("leer los últimos ingresos", error);
    return Object.fromEntries(
      (data ?? []).flatMap((row) => (row.last_sign_in_at ? [[row.person_id, row.last_sign_in_at]] : [])),
    );
  },

  async getUnitShortNames() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("unit_short_names");
    if (error) fail("leer quiénes viven en cada vivienda", error);
    return (data ?? []).map((row) => ({ unitId: row.unit_id, name: row.short_name }));
  },

  async addVehicle(unitId, plate) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("vehicles").insert({ community_id: communityId, unit_id: unitId, plate });
    return error ? changeError("agregar la patente", error) : { ok: true };
  },

  async getMaintenanceRequests({ statuses, scope, page, perPage }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("maintenance_requests")
      .select(MAINTENANCE_COLUMNS, { count: "exact" })
      .eq("community_id", communityId)
      .in("status", statuses);
    if (scope) query = query.eq("scope", scope);
    const from = (page - 1) * perPage;
    // * Urgentes primero (en el enum, 'urgent' va después de 'normal') y luego las más recientes.
    const { data, error, count } = await query
      .order("priority", { ascending: false })
      .order("created_at", { ascending: false })
      .range(from, from + perPage - 1);
    if (error) fail("leer las solicitudes de mantención", error);
    const info = await maintenanceViewerInfo(
      supabase,
      data.map((row) => row.id),
    );
    return { requests: data.map((row) => toMaintenance(row, info.get(row.id))), total: count ?? 0 };
  },

  /** Quién reportó: nombre (y correo) solo para la gestión; al resto la base no se lo entrega. */
  async getMaintenanceRequest(id, viewer) {
    const supabase = await createSupabaseClient();
    // * Proveedor y costo vienen vacíos para quien no gestiona: RLS de maintenance_costs.
    const { data } = await supabase
      .from("maintenance_requests")
      .select(MAINTENANCE_DETAIL_COLUMNS)
      .eq("id", id)
      .maybeSingle();
    if (!data) return null;
    // * La relación es por llave compuesta: llega como lista (de 0 o 1).
    const [cost] = data.maintenance_costs;
    const [reporter, info, authors] = await Promise.all([
      viewer.manager ? maintenanceReporter(supabase, id) : null,
      maintenanceViewerInfo(supabase, [id]),
      maintenanceCommentAuthors(supabase, id),
    ]);
    return {
      ...toMaintenance(data, info.get(id)),
      reporterName: reporter?.name ?? undefined,
      updates: data.maintenance_updates
        .toSorted((a, b) => a.created_at.localeCompare(b.created_at))
        .map((u) => ({
          id: u.id,
          status: u.status,
          note: u.note ?? undefined,
          authorName: u.author_name ?? undefined,
          createdAt: iso(u.created_at),
        })),
      comments: data.maintenance_comments
        .toSorted((a, b) => a.created_at.localeCompare(b.created_at))
        .map((c) => ({
          id: c.id,
          body: c.body,
          authorId: authors.get(c.id)?.authorId,
          authorName: c.author_name ?? undefined,
          byReporter: authors.get(c.id)?.byReporter ?? false,
          createdAt: iso(c.created_at),
        })),
      cost: cost ? { provider: cost.provider ?? undefined, amount: cost.amount ?? undefined } : undefined,
    };
  },

  async createMaintenanceRequest(input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("maintenance_requests")
      .insert({
        community_id: communityId,
        title: input.title,
        description: input.description,
        category: input.category,
        priority: input.priority,
        scope: input.scope,
        unit_id: input.unitId ?? null,
      })
      .select("id")
      .single();
    if (error) fail("reportar el problema", error);
    return data.id;
  },

  async addMaintenancePhoto(requestId, photo, kind = "report") {
    const supabase = await createSupabaseClient();
    await storePhoto(supabase, MAINTENANCE_BUCKET, requestId, photo, ({ path, thumbPath }) =>
      supabase.from("maintenance_photos").insert({
        community_id: communityId,
        request_id: requestId,
        storage_path: path,
        thumb_path: thumbPath,
        width: photo.width,
        height: photo.height,
        sort_order: photo.sortOrder,
        kind,
      }),
    );
  },

  async setMaintenanceSupport(requestId, personId, supported) {
    const supabase = await createSupabaseClient();
    const { error } = supported
      ? await supabase
          .from("maintenance_supports")
          .upsert(
            { community_id: communityId, request_id: requestId, person_id: personId },
            { onConflict: "request_id,person_id", ignoreDuplicates: true },
          )
      : await supabase.from("maintenance_supports").delete().eq("request_id", requestId).eq("person_id", personId);
    return error ? changeError("guardar tu apoyo", error) : { ok: true };
  },

  // * El autor lo pone la base desde la sesión (set_maintenance_author).
  async addMaintenanceComment(requestId, body) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase
      .from("maintenance_comments")
      .insert({ community_id: communityId, request_id: requestId, body });
    return error ? changeError("enviar el mensaje", error) : { ok: true };
  },

  async editOwnMaintenance(requestId, _personId, input) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("edit_own_maintenance", {
      p_id: requestId,
      p_title: input.title,
      p_description: input.description,
      p_category: input.category,
      p_priority: input.priority,
    });
    return error ? changeError("editar la solicitud", error) : { ok: true };
  },

  async withdrawOwnMaintenance(requestId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("withdraw_own_maintenance", { p_id: requestId });
    return error ? changeError("retirar la solicitud", error) : { ok: true };
  },

  async confirmMaintenance(requestId, answer) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("confirm_maintenance", {
      p_id: requestId,
      p_ok: answer.ok,
      p_note: answer.note,
    });
    return error ? changeError("confirmar la solicitud", error) : { ok: true };
  },

  async getMaintenanceReporterEmail(requestId) {
    const supabase = await createSupabaseClient();
    return (await maintenanceReporter(supabase, requestId))?.email ?? null;
  },

  async getHousehold(unitId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("unit_household", { p_unit_id: unitId });
    if (error) fail("leer las personas de la vivienda", error);
    return data.map((person) => ({
      id: person.id,
      name: person.full_name,
      rut: person.rut ?? undefined,
      foreignId: person.foreign_id ?? undefined,
    }));
  },

  async getAdministrationEmails() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("maintenance_alert_emails");
    if (error) fail("leer los correos de la administración", error);
    return data ?? [];
  },

  async getLoginPasskeyEnabled() {
    // * Sin sesión: la función solo dice si la passkey está encendida en el condominio.
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("login_passkey_enabled", { p_community_id: communityId });
    if (error) fail("leer las opciones de ingreso", error);
    return data ?? false;
  },

  async getSecureLogins() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("people_with_secure_login");
    if (error) fail("leer el ingreso seguro de las personas", error);
    return Object.fromEntries((data ?? []).map((row) => [row.person_id, { totp: row.totp, passkeys: row.passkeys }]));
  },

  async getSecureLoginUsage() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("secure_login_usage");
    if (error) fail("leer cuántas personas usan el ingreso seguro", error);
    return data?.[0] ?? { totp: 0, passkeys: 0 };
  },

  async resetSecureLogin(personId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("reset_secure_login", { p_person_id: personId });
    // * P0002: ya no tenía nada que restablecer (otra persona lo hizo antes).
    if (error?.code === "P0002") return { ok: false, message: error.message };
    return error ? changeError("restablecer su ingreso", error) : { ok: true };
  },

  async getContactChangeConciergeEmails() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("contact_change_concierge_emails");
    if (error) fail("leer el correo de conserjería", error);
    return data ?? [];
  },

  async getMaintenancePhoto(photoId, thumb) {
    const supabase = await createSupabaseClient();
    const { data: photo } = await supabase
      .from("maintenance_photos")
      .select("storage_path, thumb_path")
      .eq("id", photoId)
      .maybeSingle();
    return photo ? downloadPhoto(supabase, MAINTENANCE_BUCKET, photo, thumb) : null;
  },

  async changeMaintenanceStatus(id, change) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("change_maintenance_status", {
      p_id: id,
      p_status: change.status,
      p_note: change.note,
      p_assignee: change.assignee,
      p_provider: change.provider,
      p_amount: change.amount,
    });
    return error ? changeError("cambiar el estado", error) : { ok: true };
  },

  async updateMaintenanceDetails(id, details) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("maintenance_requests")
      .update({
        category: details.category,
        priority: details.priority,
        scope: details.scope,
        unit_id: details.scope === "unit" ? (details.unitId ?? null) : null,
      })
      .eq("id", id)
      .select("id");
    if (error) return changeError("corregir la solicitud", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async getAuditLog({ actions, tables, page, perPage }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("audit_log")
      .select(
        "id, table_name, record_id, action, actor_person_id, actor_concierge_id, old_data, new_data, created_at",
        {
          count: "exact",
        },
      )
      .eq("community_id", communityId)
      .in("action", actions);
    if (tables?.length) query = query.in("table_name", tables);
    const from = (page - 1) * perPage;
    const { data, error, count } = await query
      .order("created_at", { ascending: false })
      .range(from, from + perPage - 1);
    if (error) fail("leer la auditoría", error);
    return {
      total: count ?? 0,
      entries: data.map((row): AuditEntry => ({
        id: String(row.id),
        table: row.table_name,
        recordId: row.record_id ?? undefined,
        action: row.action as AuditAction,
        actorId: row.actor_person_id ?? undefined,
        actorConciergeId: row.actor_concierge_id ?? undefined,
        oldData: (row.old_data as Record<string, unknown> | null) ?? undefined,
        newData: (row.new_data as Record<string, unknown> | null) ?? undefined,
        createdAt: iso(row.created_at),
      })),
    };
  },

  async deleteVehicle(vehicleId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("vehicles").delete().eq("id", vehicleId).select("id");
    if (error) return changeError("quitar la patente", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async getCurrentMember() {
    const supabase = await createSupabaseClient();
    // * getClaims() verifica la firma del token; getSession() solo lo lee de la cookie.
    const { data: auth } = await supabase.auth.getClaims();
    const userId = auth?.claims.sub;
    if (!userId) return null;

    // * Si el super administrador la bloqueó, la app le muestra el aviso y le quita la gestión (getSession).
    const [{ data: person, error }, { data: blocked, error: blockedError }] = await Promise.all([
      supabase
        .from("people")
        .select(
          "id, full_name, email, role, committee_responsible, unit_members(relation, units(id, label)), privacy_notice_reads(version)",
        )
        .eq("auth_user_id", userId)
        .eq("active", true)
        .maybeSingle(),
      supabase.rpc("current_person_blocked"),
    ]);
    if (error) fail("leer tu perfil", error);
    if (blockedError) fail("revisar si tu cuenta está bloqueada", blockedError);
    if (!person) return null;

    const units = person.unit_members
      .flatMap((member) => (member.units ? [{ ...member.units, relation: member.relation }] : []))
      .toSorted(byLabel);
    return {
      resident: {
        id: person.id,
        name: person.full_name,
        email: person.email ?? "",
        unitId: units[0]?.id,
        role: person.role,
        blocked,
        committeeResponsible: person.committee_responsible,
        privacyNoticeRead: person.privacy_notice_reads?.version ?? null,
      },
      units,
    };
  },

  async getParkingReservations({ from, unitId }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("parking_reservations")
      .select(RESERVATION_COLUMNS)
      .eq("community_id", communityId)
      .is("cancelled_at", null)
      .gt("ends_at", from.toISOString())
      .order("starts_at");
    if (unitId !== undefined) query = query.eq("unit_id", unitId);
    const { data, error } = await query;
    if (error) fail("leer las reservas", error);
    return data.map(toReservation);
  },

  async getBusySlots(from) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("parking_busy_slots", { p_from: from.toISOString() });
    if (error) fail("leer los horarios ocupados", error);
    return data.map((slot) => ({ spotId: slot.spot_id, startsAt: iso(slot.starts_at), endsAt: iso(slot.ends_at) }));
  },

  async getParkingRules() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .select("parking_max_hours, parking_max_active_per_unit, parking_booking_window_days, parking_slot_minutes")
      .eq("community_id", communityId)
      .single();
    if (error) fail("leer las reglas de reserva", error);
    return {
      maxHours: data.parking_max_hours,
      maxActivePerUnit: data.parking_max_active_per_unit,
      bookingWindowDays: data.parking_booking_window_days,
      slotMinutes: data.parking_slot_minutes,
    };
  },

  async reserveParkingSpot(request, now) {
    /**
     * * Las reglas se validan antes con lo que este vecino puede ver (sus reservas y los horarios ocupados), para
     * * dar el mensaje exacto. La base las vuelve a aplicar en reserve_parking_spot(): por la API no se saltan.
     */
    const [own, busy, rules] = await Promise.all([
      this.getParkingReservations({ from: now, unitId: request.unitId }),
      this.getBusySlots(now),
      this.getParkingRules(),
    ]);
    const others = busy.map((slot) => ({ ...slot, id: "", unitId: "", residentId: "", createdAt: "" }));
    const error = validateReservation(request, {
      now,
      spots: config.parking.spots,
      rules,
      reservations: [...own, ...others],
    });
    if (error) return { ok: false, error };

    const supabase = await createSupabaseClient();
    const { data, error: insertError } = await supabase.rpc("reserve_parking_spot", {
      p_unit_id: request.unitId,
      p_spot_id: request.spotId,
      p_starts_at: request.startsAt.toISOString(),
      p_ends_at: request.endsAt.toISOString(),
      p_accepts_accessible: request.acceptsAccessibleTerms ?? false,
    });

    if (insertError) {
      // ! 23P01: otro vecino tomó el mismo horario entre la validación y el insert (restricción de exclusión).
      if (insertError.code === "23P01") {
        const spot = config.parking.spots.find((s) => s.id === request.spotId);
        return {
          ok: false,
          error: {
            code: "spot-taken",
            message: `${spot?.label ?? "El estacionamiento"} ya está reservado en ese horario.`,
          },
        };
      }
      // * 42501: vivienda ajena. 23514: una regla de la base (el mensaje ya viene en español).
      if (insertError.code === "42501") return { ok: false, error: rejected };
      if (insertError.code === "23514") return { ok: false, error: { code: "rejected", message: insertError.message } };
      fail("guardar la reserva", insertError);
    }
    return { ok: true, reservation: toReservation(data) };
  },

  // * La base de datos verifica que la reserva sea de una vivienda de quien cancela y usa su propio "ahora".
  async cancelParkingReservation(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("cancel_parking_reservation", { p_id: id });
    return !error && data === true;
  },

  // * La base verifica el perfil (conserjería, administración o super administrador) y usa su propio "ahora".
  async staffCancelParkingReservation(id) {
    const supabase = await createSupabaseClient();
    const { data: before } = await supabase
      .from("parking_reservations")
      .select(RESERVATION_COLUMNS)
      .eq("id", id)
      .maybeSingle();
    if (!before) return null;
    const { data: done, error } = await supabase.rpc("cancel_parking_reservation", { p_id: id });
    return !error && done === true ? toReservation(before) : null;
  },

  async getUnitVisitorEntries(unitId, from) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("unit_visitor_entries", {
      p_unit_id: unitId,
      p_from: from.toISOString(),
    });
    if (error) fail("leer las visitas de la vivienda", error);
    return data.map((row) =>
      toVisitorEntry({
        ...row,
        rut: null,
        foreign_id: null,
        phone: null,
        notes: null,
        entry_concierge_id: null,
        exit_concierge_id: null,
      }),
    );
  },

  async getVisitorEntries({ unitId, from, to, open, limit }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("visitor_entries")
      .select(VISITOR_COLUMNS)
      .eq("community_id", communityId)
      .order("entered_at", { ascending: false });
    if (unitId !== undefined) query = query.eq("unit_id", unitId);
    if (from) query = query.gte("entered_at", from.toISOString());
    if (to) query = query.lt("entered_at", to.toISOString());
    if (open) query = query.is("exited_at", null);
    if (limit) query = query.limit(limit);
    const { data, error } = await query;
    if (error) fail("leer las visitas", error);
    return data.map(toVisitorEntry);
  },

  async getVisitorPasses({ id, unitId, from, to }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("visitor_passes")
      .select(PASS_COLUMNS)
      .eq("community_id", communityId)
      .order("visit_on")
      .order("first_name");
    if (id !== undefined) query = query.eq("id", id);
    if (unitId !== undefined) query = query.eq("unit_id", unitId);
    if (from !== undefined) query = query.gte("visit_on", from);
    if (to !== undefined) query = query.lte("visit_on", to);
    const { data, error } = await query;
    if (error) fail("leer las visitas autorizadas", error);
    return data.map(toVisitorPass);
  },

  // * Quién autoriza, el día y el máximo los revisa la base (create_visitor_pass), con su propia fecha.
  async createVisitorPass(input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("create_visitor_pass", {
      p_unit_id: input.unitId,
      p_visit_on: input.visitOn,
      p_first_name: input.firstName,
      p_last_name: input.lastName,
      p_rut: input.rut ?? "",
      p_foreign_id: input.foreignId ?? "",
      p_plate: input.plate ?? "",
      p_skip_call: input.skipCall,
      p_phone: input.phone ?? "",
      p_company: input.company ?? "",
      p_extra_plates: input.extraPlates ?? [],
    });
    return error ? frequentError("autorizar la visita", error) : { ok: true, id: data };
  },

  async cancelVisitorPass(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("cancel_visitor_pass", { p_id: id });
    return error ? frequentError("anular la autorización", error) : { ok: true };
  },

  async getWorkPermits({ unitId }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("parking_work_permits")
      .select("id, unit_id, spot_id, plate, description, starts_on, ends_on, schedule, closed_at, close_reason")
      .eq("community_id", communityId)
      .order("starts_on");
    if (unitId !== undefined) query = query.eq("unit_id", unitId);
    const { data, error } = await query;
    if (error) fail("leer los permisos por obra", error);
    return data.map((row) => ({
      id: row.id,
      unitId: row.unit_id,
      spotId: row.spot_id,
      plate: row.plate,
      description: row.description,
      startsOn: row.starts_on,
      endsOn: row.ends_on,
      schedule: row.schedule as WorkPermitSchedule,
      closedAt: row.closed_at ? iso(row.closed_at) : undefined,
      closeReason: row.close_reason ?? undefined,
    }));
  },

  // * Quién, los plazos y los máximos los revisa la base con su propia fecha.
  async createWorkPermit(input) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("create_work_permit", {
      p_unit_id: input.unitId,
      p_spot_id: input.spotId,
      p_plate: input.plate,
      p_description: input.description,
      p_starts_on: input.startsOn,
      p_ends_on: input.endsOn,
      p_schedule: input.schedule,
    });
    return error ? permitError("registrar el permiso", error) : { ok: true };
  },

  async closeWorkPermit(id, reason) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("close_work_permit", { p_id: id, p_reason: reason });
    return error ? permitError("terminar el permiso", error) : { ok: true };
  },

  async extendWorkPermit(id, until) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("extend_work_permit", { p_id: id, p_until: until });
    return error ? permitError("extender el permiso", error) : { ok: true };
  },

  async getFrequentVisitors({ unitId, statuses }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("frequent_visitors")
      .select(FREQUENT_COLUMNS)
      .eq("community_id", communityId)
      .in("status", statuses)
      .order("first_name")
      .order("last_name");
    if (unitId !== undefined) query = query.eq("unit_id", unitId);
    const { data, error } = await query;
    if (error) fail("leer las visitas frecuentes", error);
    return data.map(toFrequentVisitor);
  },

  // * Quién pide, el límite y si queda pendiente o aprobada lo decide la base (request_frequent_visitor).
  async requestFrequentVisitor(input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("request_frequent_visitor", {
      p_unit_id: input.unitId,
      p_first_name: input.firstName,
      p_last_name: input.lastName,
      p_rut: input.rut ?? "",
      p_foreign_id: input.foreignId ?? "",
      p_relation: input.relation,
      p_plates: input.plates,
    });
    return error ? frequentError("agregar la visita frecuente", error) : { ok: true, id: data };
  },

  async addFrequentVisitorPlate(id, plate) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("add_frequent_visitor_plate", { p_id: id, p_plate: plate });
    return error ? frequentError("agregar la patente", error) : { ok: true };
  },

  async removeFrequentVisitorPlate(plateId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("remove_frequent_visitor_plate", { p_plate_id: plateId });
    return error ? frequentError("quitar la patente", error) : { ok: true };
  },

  async removeFrequentVisitor(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("remove_frequent_visitor", { p_id: id });
    return error ? frequentError("dar de baja la visita frecuente", error) : { ok: true };
  },

  async reviewFrequentVisitor(id, approve, note) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("review_frequent_visitor", {
      p_id: id,
      p_approve: approve,
      p_note: note ?? "",
    });
    return error ? frequentError("revisar la visita frecuente", error) : { ok: true };
  },

  async getFrequentVisitorLimit() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .select("frequent_visitors_per_unit")
      .eq("community_id", communityId)
      .maybeSingle();
    if (error) fail("leer el límite de visitas frecuentes", error);
    return data?.frequent_visitors_per_unit ?? 10;
  },

  async setFrequentVisitorLimit(limit) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .update({ frequent_visitors_per_unit: limit })
      .eq("community_id", communityId)
      .select("community_id");
    if (error) return changeError("cambiar el límite de visitas frecuentes", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async getRetentionSettings() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .select(
        "reservation_retention_months, visitor_retention_months, frequent_visitor_retention_months, audit_retention_months, inactive_person_retention_months, maintenance_photo_retention_months, notification_retention_months, pet_retention_months, parcel_retention_months, announcement_retention_months, logbook_retention_months, certificate_retention_months",
      )
      .eq("community_id", communityId)
      .maybeSingle();
    if (error) fail("leer los plazos de conservación", error);
    const fallback = defaultRetention();
    return {
      reservations: data?.reservation_retention_months ?? fallback.reservations,
      visitors: data?.visitor_retention_months ?? fallback.visitors,
      frequentVisitors: data?.frequent_visitor_retention_months ?? fallback.frequentVisitors,
      audit: data?.audit_retention_months ?? fallback.audit,
      inactivePeople: data?.inactive_person_retention_months ?? fallback.inactivePeople,
      maintenancePhotos: data?.maintenance_photo_retention_months ?? fallback.maintenancePhotos,
      notifications: data?.notification_retention_months ?? fallback.notifications,
      pets: data?.pet_retention_months ?? fallback.pets,
      parcels: data?.parcel_retention_months ?? fallback.parcels,
      announcements: data?.announcement_retention_months ?? fallback.announcements,
      logbook: data?.logbook_retention_months ?? fallback.logbook,
      certificates: data?.certificate_retention_months ?? fallback.certificates,
    };
  },

  async setRetentionSettings(settings) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .update({
        reservation_retention_months: settings.reservations,
        visitor_retention_months: settings.visitors,
        frequent_visitor_retention_months: settings.frequentVisitors,
        audit_retention_months: settings.audit,
        inactive_person_retention_months: settings.inactivePeople,
        maintenance_photo_retention_months: settings.maintenancePhotos,
        notification_retention_months: settings.notifications,
        pet_retention_months: settings.pets,
        parcel_retention_months: settings.parcels,
        announcement_retention_months: settings.announcements,
        logbook_retention_months: settings.logbook,
        certificate_retention_months: settings.certificates,
      })
      .eq("community_id", communityId)
      .select("community_id");
    if (error) return changeError("cambiar los plazos de conservación", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async getPublicPrivacyNotice() {
    const supabase = await createSupabaseClient();
    // * Con una función: la página es pública y la configuración solo la leen los miembros.
    const { data, error } = await supabase.rpc("public_privacy_notice", { p_community: communityId }).maybeSingle();
    if (error) fail("leer el aviso de privacidad", error);
    const fallback = defaultRetention();
    return {
      controllerName: data?.controller_name ?? null,
      contactEmail: data?.contact_email ?? null,
      retention: {
        reservations: data?.reservation_months ?? fallback.reservations,
        visitors: data?.visitor_months ?? fallback.visitors,
        frequentVisitors: data?.frequent_visitor_months ?? fallback.frequentVisitors,
        audit: data?.audit_months ?? fallback.audit,
        inactivePeople: data?.inactive_person_months ?? fallback.inactivePeople,
        maintenancePhotos: data?.maintenance_photo_months ?? fallback.maintenancePhotos,
        notifications: data?.notification_months ?? fallback.notifications,
        pets: data?.pet_months ?? fallback.pets,
        parcels: data?.parcel_months ?? fallback.parcels,
        announcements: data?.announcement_months ?? fallback.announcements,
        logbook: data?.logbook_months ?? fallback.logbook,
        certificates: data?.certificate_months ?? fallback.certificates,
      },
    };
  },

  async setPrivacyContact(contact) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .update({ privacy_controller_name: contact.controllerName, privacy_contact_email: contact.contactEmail })
      .eq("community_id", communityId)
      .select("community_id");
    if (error) return changeError("cambiar el responsable de los datos", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async getPrivacyNoticeRead(personId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("privacy_notice_reads")
      .select("version")
      .eq("person_id", personId)
      .maybeSingle();
    if (error) fail("revisar si leíste el aviso de privacidad", error);
    return data?.version ?? null;
  },

  async readPrivacyNotice(_personId, version) {
    const supabase = await createSupabaseClient();
    // * La base toma a la persona de la sesión: nadie deja constancia por otro.
    const { error } = await supabase.rpc("read_privacy_notice", { p_version: version });
    if (error) return changeError("guardar que leíste el aviso de privacidad", error);
    return { ok: true };
  },

  async getPrivacyReadSummary(version) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("privacy_notice_summary", { p_version: version }).maybeSingle();
    if (error) fail("contar quiénes leyeron el aviso de privacidad", error);
    return { read: data?.read_count ?? 0, total: data?.total ?? 0 };
  },

  async getCertificateIssuer() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("certificate_settings")
      .select(
        "community_rut, address, commune, company_name, company_rut, representative_name, representative_rut, validity_days",
      )
      .eq("community_id", communityId)
      .maybeSingle();
    if (error) fail("leer los datos del certificado", error);
    if (!data) return null;
    return {
      communityRut: data.community_rut,
      address: data.address,
      commune: data.commune,
      companyName: data.company_name,
      companyRut: data.company_rut,
      representativeName: data.representative_name,
      representativeRut: data.representative_rut,
      validityDays: data.validity_days,
    };
  },

  async setCertificateIssuer(issuer) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("save_certificate_settings", {
      p_community_rut: issuer.communityRut,
      p_address: issuer.address,
      p_commune: issuer.commune,
      p_company_name: issuer.companyName,
      p_company_rut: issuer.companyRut,
      p_representative_name: issuer.representativeName,
      p_representative_rut: issuer.representativeRut,
      p_validity_days: issuer.validityDays,
    });
    return error ? changeError("cambiar los datos del certificado", error) : { ok: true };
  },

  async getCertificateSignature() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("certificate_signature_preview").maybeSingle();
    if (error) fail("leer la firma del certificado", error);
    return data ? { pngBase64: compactBase64(data.png_base64), width: data.width, height: data.height } : null;
  },

  async setCertificateSignature(signature) {
    const supabase = await createSupabaseClient();
    // * Los tipos generados no saben que null quita la firma.
    const { error } = await supabase.rpc("set_certificate_signature", {
      p_png_base64: (signature?.pngBase64 ?? null) as string,
      p_width: (signature?.width ?? null) as number,
      p_height: (signature?.height ?? null) as number,
    });
    return error ? changeError("cambiar la firma del certificado", error) : { ok: true };
  },

  async getCertificateLogo() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("certificate_logo_preview").maybeSingle();
    if (error) fail("leer el logo del certificado", error);
    return data ? { pngBase64: compactBase64(data.png_base64), width: data.width, height: data.height } : null;
  },

  async setCertificateLogo(logo) {
    const supabase = await createSupabaseClient();
    // * Los tipos generados no saben que null quita el logo.
    const { error } = await supabase.rpc("set_certificate_logo", {
      p_png_base64: (logo?.pngBase64 ?? null) as string,
      p_width: (logo?.width ?? null) as number,
      p_height: (logo?.height ?? null) as number,
    });
    return error ? changeError("cambiar el logo del certificado", error) : { ok: true };
  },

  async issueResidenceCertificate({ unitId, personIds, purpose }) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .rpc("issue_residence_certificate", { p_unit_id: unitId, p_person_ids: personIds, p_purpose: purpose ?? "" })
      .single();
    // * 42501: sin permiso o la sección apagada; 22023: personas ajenas o faltan datos. La base explica el motivo.
    if (error) {
      if (error.code === "42501" || error.code === "22023") return { ok: false, message: error.message };
      fail("emitir el certificado de residencia", error);
    }
    return { ok: true, document: certificateDocumentFrom({ ...data, purpose: purpose?.trim() || null }) };
  },

  async getUnitCertificates(unitId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("unit_residence_certificates", { p_unit_id: unitId });
    if (error) fail("leer los certificados de la vivienda", error);
    return (data ?? []).map((row) => ({
      id: row.id,
      folio: row.folio,
      unitLabel: row.unit_label,
      people: certificatePeople(row.people),
      purpose: row.purpose,
      issuedAt: row.issued_at,
      expiresAt: row.expires_at,
    }));
  },

  async getCertificateDocument(certificateId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("residence_certificate_document", { p_id: certificateId }).single();
    // * 42501: no es de su vivienda o la sección apagada; 22023: venció o faltan datos. La base explica el motivo.
    if (error) {
      if (error.code === "42501" || error.code === "22023") return { ok: false, message: error.message };
      fail("descargar otra vez el certificado de residencia", error);
    }
    return { ok: true, document: certificateDocumentFrom(data) };
  },

  async verifyResidenceCertificate(code) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("verify_residence_certificate", { p_code: code }).maybeSingle();
    if (error) fail("verificar el certificado de residencia", error);
    if (!data) return null;
    return {
      folio: data.folio,
      communityName: data.community_name,
      unitLabel: data.unit_label,
      names: data.names,
      issuedAt: data.issued_at,
      expiresAt: data.expires_at,
    };
  },

  async getIssuedCertificates(limit) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("residence_certificates")
      .select(
        "id, folio, code, unit_label, people, purpose, issued_at, expires_at, requester:people!residence_certificates_requested_by_fkey(full_name)",
      )
      .eq("community_id", communityId)
      .order("folio", { ascending: false })
      .limit(limit);
    if (error) fail("leer los certificados emitidos", error);
    return data.map((row) => ({
      id: row.id,
      folio: row.folio,
      code: row.code,
      unitLabel: row.unit_label,
      people: certificatePeople(row.people),
      purpose: row.purpose,
      requestedBy: row.requester?.full_name ?? null,
      issuedAt: row.issued_at,
      expiresAt: row.expires_at,
    }));
  },

  async getIndicators(actor) {
    const supabase = await createSupabaseClient();
    const detail = can(actor, "indicators:detail");
    // * La base decide qué ve cada perfil; solo se evitan las consultas que de seguro vuelven vacías.
    const [rows, snapshot, units, detailFrom, concierges] = await Promise.all([
      supabase.rpc("indicators", { p_months: INDICATOR_MONTHS }),
      canViewSnapshot(actor) ? supabase.rpc("indicator_snapshot") : Promise.resolve({ data: [], error: null }),
      detail
        ? supabase.rpc("indicator_units", { p_months: INDICATOR_MONTHS })
        : Promise.resolve({ data: [], error: null }),
      detail ? supabase.rpc("indicator_detail_from") : Promise.resolve({ data: [], error: null }),
      detail ? supabase.rpc("indicator_concierges") : Promise.resolve({ data: [], error: null }),
    ]);
    for (const result of [rows, snapshot, units, detailFrom, concierges])
      if (result.error) fail("leer los indicadores", result.error);
    return {
      rows: (rows.data ?? []).map((row) => ({
        month: row.month,
        metric: row.metric as IndicatorMetric,
        dimension: row.dimension,
        value: Number(row.value),
      })),
      snapshot: (snapshot.data ?? []).map((row) => ({
        metric: row.metric as IndicatorSnapshotMetric,
        dimension: row.dimension,
        value: Number(row.value),
      })),
      units: (units.data ?? []).map((row) => ({
        month: row.month,
        unitId: row.unit_id,
        metric: row.metric as IndicatorUnitMetric,
        value: Number(row.value),
      })),
      detailFrom: Object.fromEntries((detailFrom.data ?? []).map((row) => [row.area, row.from_month])),
      concierges: (concierges.data ?? []).map((row) => ({
        month: row.month,
        conciergeId: row.concierge_id,
        name: conciergeName({ firstName: row.first_name, lastName: row.last_name }),
        shifts: row.shifts,
        minutes: row.minutes,
      })),
    };
  },

  async getMyIndicators(viewer) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("indicator_mine", viewer.unitId ? { p_unit_id: viewer.unitId } : {});
    if (error) fail("leer los indicadores de tu vivienda", error);
    return (data ?? []).map((row) => ({
      month: row.month,
      metric: row.metric as IndicatorMineMetric,
      value: Number(row.value),
    }));
  },

  async getIndicatorFavorites() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("indicator_favorites").select("key").order("created_at");
    if (error) fail("leer tus indicadores favoritos", error);
    return (data ?? []).map((row) => row.key);
  },

  async setIndicatorFavorite(_personId, key, favorite) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_indicator_favorite", { p_key: key, p_favorite: favorite });
    // * P0001: ya tiene el máximo; 22023: una clave que no existe. La base explica el motivo.
    if (error && (error.code === "P0001" || error.code === "22023")) return { ok: false, message: error.message };
    return error ? changeError("guardar tus favoritos", error) : { ok: true };
  },

  async getCloudUsage() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("cloud_usage");
    if (error) fail("leer el espacio usado", error);
    const [row] = data ?? [];
    return row
      ? {
          databaseBytes: row.database_bytes,
          wallBytes: row.wall_bytes,
          maintenanceBytes: row.maintenance_bytes,
          petsBytes: row.pets_bytes,
          parcelsBytes: row.parcels_bytes,
          announcementsBytes: row.announcements_bytes,
          logbookBytes: row.logbook_bytes,
        }
      : null;
  },

  async findLastVisitor({ plate, rut, foreignId }) {
    if (!plate && !rut && !foreignId) return null;
    const supabase = await createSupabaseClient();
    // * Un ingreso sin identificar no tiene datos que completar.
    let query = supabase
      .from("visitor_entries")
      .select(VISITOR_COLUMNS)
      .eq("community_id", communityId)
      .eq("unidentified", false);
    if (plate) query = query.eq("plate", plate);
    else if (rut) query = query.eq("rut", rut);
    else query = query.eq("foreign_id", foreignId ?? "");
    const { data } = await query.order("entered_at", { ascending: false }).limit(1).maybeSingle();
    return data ? toVisitorEntry(data) : null;
  },

  async createVisitorOccupancy({ unitId, spotId, personId, startsAt, endsAt, countsTowardLimit }) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("parking_reservations")
      .insert({
        community_id: communityId,
        unit_id: unitId,
        person_id: personId,
        spot_id: spotId,
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
        counts_toward_limit: countsTowardLimit,
      })
      .select("id")
      .single();
    // ! 23P01: alguien reservó ese estacionamiento entre la consulta y el registro.
    if (error?.code === "23P01") return { ok: false, reason: "taken" };
    if (error) fail("registrar la ocupación del estacionamiento", error);
    return { ok: true, reservationId: data.id };
  },

  // * La hora de entrada la pone la base (now()): no depende del reloj del servidor de la app.
  async registerVisitorEntry(input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("visitor_entries")
      .insert({
        community_id: communityId,
        unit_id: input.unitId,
        kind: input.kind,
        unidentified: input.unidentified ?? false,
        description: input.description ?? null,
        first_name: input.firstName ?? null,
        last_name: input.lastName ?? null,
        rut: input.rut ?? null,
        foreign_id: input.foreignId ?? null,
        phone: input.phone ?? null,
        plate: input.plate ?? null,
        parking: input.parking,
        spot_id: input.spotId ?? null,
        reservation_id: input.reservationId ?? null,
        frequent_visitor_id: input.frequentVisitorId ?? null,
        visitor_pass_id: input.visitorPassId ?? null,
        company: input.company ?? null,
      })
      .select(VISITOR_COLUMNS)
      .single();
    if (error) fail("registrar el ingreso", error);
    return toVisitorEntry(data);
  },

  async registerVisitorExit(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("register_visitor_exit", { p_id: id });
    if (error) fail("registrar la salida", error);
    return data === null ? null : { released: data };
  },

  // * La base verifica el perfil y usa su propio "ahora"; la restricción de exclusión evita el choque.
  async extendVisitorStay(id, until, note) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("extend_visitor_stay", {
      p_id: id,
      p_until: until.toISOString(),
      p_note: note,
    });
    if (error?.code === "23P01") return "taken";
    if (error?.code === "22023") return "not-found";
    if (error) fail("extender el plazo de la visita", error);
    return data ? "ok" : "not-found";
  },

  async getWallTags() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("wall_tags").select("id, name, active").eq("community_id", communityId);
    if (error) fail("leer las etiquetas", error);
    return data.toSorted((a, b) => a.name.localeCompare(b.name, config.locale));
  },

  async createWallTag(name) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("wall_tags").insert({ community_id: communityId, name });
    if (error) fail("crear la etiqueta", error);
  },

  async updateWallTag(id, changes) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("wall_tags").update(changes).eq("id", id);
    if (error) fail("cambiar la etiqueta", error);
  },

  // * Las publicaciones que la usaban quedan sin etiqueta (on delete set null en la base).
  async deleteWallTag(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("wall_tags").delete().eq("id", id);
    if (error) fail("eliminar la etiqueta", error);
  },

  async getWallTagUsage() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("wall_posts")
      .select("tag_id")
      .eq("community_id", communityId)
      .not("tag_id", "is", null);
    if (error) fail("contar las publicaciones por etiqueta", error);
    const usage: Record<string, number> = {};
    for (const { tag_id } of data) if (tag_id) usage[tag_id] = (usage[tag_id] ?? 0) + 1;
    return usage;
  },

  async getWallPosts({ tagId, offset, limit, viewerId }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("wall_posts")
      .select(POST_COLUMNS, { count: "exact" })
      .eq("community_id", communityId)
      .not("published_at", "is", null)
      .order("published_at", { ascending: false })
      .range(offset, offset + limit - 1);
    if (tagId) query = query.eq("tag_id", tagId);
    const { data, error, count } = await query.overrideTypes<PostRow[], { merge: false }>();
    if (error) fail("leer el muro", error);
    return { posts: await withLikes(supabase, data, viewerId), total: count ?? data.length };
  },

  async getWallPost(postId, viewerId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("wall_posts")
      .select(POST_COLUMNS)
      .eq("id", postId)
      .not("published_at", "is", null)
      .overrideTypes<PostRow[], { merge: false }>();
    // * Un id que no es uuid da error: se trata como "no existe".
    if (error || data.length === 0) return null;
    const [post] = await withLikes(supabase, data, viewerId);
    return post;
  },

  // * El autor lo completa la base con la sesión (set_wall_author): estos valores se reemplazan.
  async createWallPost(input, writer, notify = true) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("wall_posts")
      .insert({
        community_id: communityId,
        title: input.title,
        body: input.body,
        notify,
        tag_id: input.tagId ?? null,
        author_unit_id: writer.unitId ?? null,
        author_name: writer.author.name,
        author_role: writer.author.role,
      })
      .select("id")
      .single();
    if (error) fail("crear la publicación", error);
    return data.id;
  },

  async updateWallPost(postId, input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("wall_posts")
      .update({ title: input.title, body: input.body, tag_id: input.tagId ?? null })
      .eq("id", postId)
      .select("id");
    if (error) fail("editar la publicación", error);
    // * RLS no da error si no es su autor: simplemente no actualiza ninguna fila.
    if (!data.length) throw new Error("No se pudo editar la publicación: no existe o no eres su autor.");
  },

  async addWallPhoto(postId, photo) {
    const supabase = await createSupabaseClient();
    await storePhoto(supabase, WALL_BUCKET, postId, photo, ({ path, thumbPath }) =>
      supabase.from("wall_photos").insert({
        community_id: communityId,
        post_id: postId,
        storage_path: path,
        thumb_path: thumbPath,
        width: photo.width,
        height: photo.height,
        sort_order: photo.sortOrder,
      }),
    );
  },

  async publishWallPost(postId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase
      .from("wall_posts")
      .update({ published_at: new Date().toISOString() })
      .eq("id", postId);
    if (error) fail("publicar", error);
  },

  async getWallPostAuthorId(postId) {
    const supabase = await createSupabaseClient();
    const { data } = await supabase.from("wall_posts").select("author_id").eq("id", postId).maybeSingle();
    return data ? (data.author_id ?? "") : null;
  },

  async getWallCommentAuthorId(commentId) {
    const supabase = await createSupabaseClient();
    const { data } = await supabase.from("wall_comments").select("author_id").eq("id", commentId).maybeSingle();
    return data ? (data.author_id ?? "") : null;
  },

  async deleteWallPost(postId) {
    const supabase = await createSupabaseClient();
    const { data: photos } = await supabase
      .from("wall_photos")
      .select("storage_path, thumb_path")
      .eq("post_id", postId);
    // * Primero la publicación (sus fotos se van en cascada) y después los archivos: si RLS no la deja borrar,
    // * las fotos siguen intactas.
    const { data, error } = await supabase.from("wall_posts").delete().eq("id", postId).select("id");
    if (error) fail("borrar la publicación", error);
    if (data.length) await removePhotoFiles(supabase, WALL_BUCKET, photoFiles(photos ?? []));
  },

  async deleteWallPhotos(photoIds) {
    const supabase = await createSupabaseClient();
    // * Primero el registro: si RLS no lo permite no borra nada y el archivo queda intacto.
    const { data, error } = await supabase
      .from("wall_photos")
      .delete()
      .in("id", photoIds)
      .select("storage_path, thumb_path");
    if (error) fail("borrar la foto", error);
    if (!data.length) throw new Error("No se pudo borrar la foto: no existe o no tienes permiso.");
    await removePhotoFiles(supabase, WALL_BUCKET, photoFiles(data));
  },

  async reorderWallPhotos(postId, photoIds) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("reorder_wall_photos", { p_post_id: postId, p_photo_ids: photoIds });
    if (error) fail("ordenar las fotos", error);
  },

  async getWallPhoto(photoId, thumb) {
    const supabase = await createSupabaseClient();
    const { data: photo } = await supabase
      .from("wall_photos")
      .select("storage_path, thumb_path")
      .eq("id", photoId)
      .maybeSingle();
    return photo ? downloadPhoto(supabase, WALL_BUCKET, photo, thumb) : null;
  },

  async setWallLike(postId, personId, liked) {
    const supabase = await createSupabaseClient();
    const { error } = liked
      ? await supabase
          .from("wall_likes")
          .upsert(
            { community_id: communityId, post_id: postId, person_id: personId },
            { onConflict: "post_id,person_id", ignoreDuplicates: true },
          )
      : await supabase.from("wall_likes").delete().eq("post_id", postId).eq("person_id", personId);
    if (error) fail("guardar el me gusta", error);
  },

  async addWallComment(postId, body, writer) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("wall_comments").insert({
      community_id: communityId,
      post_id: postId,
      body,
      author_unit_id: writer.unitId ?? null,
      author_name: writer.author.name,
      author_role: writer.author.role,
    });
    if (error) fail("guardar el comentario", error);
  },

  async deleteWallComment(commentId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("wall_comments").delete().eq("id", commentId);
    if (error) fail("borrar el comentario", error);
  },

  async getUpcomingEvents() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("upcoming_events")
      .select("id, title, starts_at, location, link_url, note")
      .eq("community_id", communityId)
      .order("starts_at");
    if (error) fail("leer los próximos eventos", error);
    return data.map((event) => ({
      id: event.id,
      title: event.title,
      startsAt: iso(event.starts_at),
      location: event.location ?? undefined,
      linkUrl: event.link_url ?? undefined,
      note: event.note ?? undefined,
    }));
  },

  async createUpcomingEvent(input) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("upcoming_events").insert({
      community_id: communityId,
      title: input.title,
      starts_at: input.startsAt,
      location: input.location ?? null,
      link_url: input.linkUrl ?? null,
      note: input.note ?? null,
    });
    if (error) fail("guardar el evento", error);
  },

  async deleteUpcomingEvent(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("upcoming_events").delete().eq("id", id);
    if (error) fail("borrar el evento", error);
  },

  async getCommunityDirectory() {
    const supabase = await createSupabaseClient();
    const [groups, contacts, account, links, notes] = await Promise.all([
      supabase
        .from("directory_groups")
        .select("id, key, title, email, phone")
        .eq("community_id", communityId)
        .order("sort_order"),
      supabase
        .from("directory_contacts")
        .select("id, group_id, name, role_title, unit_label, phone, email")
        .eq("community_id", communityId)
        .order("sort_order"),
      supabase
        .from("directory_bank_accounts")
        .select("holder, tax_id, bank, account_type, account_number")
        .eq("community_id", communityId)
        .maybeSingle(),
      supabase
        .from("directory_links")
        .select("id, label, url, description")
        .eq("community_id", communityId)
        .order("sort_order"),
      supabase.from("directory_notes").select("id, title, body").eq("community_id", communityId).order("sort_order"),
    ]);
    const error = groups.error ?? contacts.error ?? account.error ?? links.error ?? notes.error;
    if (error) fail("leer el directorio", error);
    return {
      groups: (groups.data ?? []).map((group) => ({
        id: group.id,
        key: group.key ?? undefined,
        title: group.title,
        email: group.email ?? undefined,
        phone: group.phone ?? undefined,
        contacts: (contacts.data ?? [])
          .filter((contact) => contact.group_id === group.id)
          .map((contact) => ({
            id: contact.id,
            name: contact.name,
            role: contact.role_title ?? undefined,
            unitLabel: contact.unit_label ?? undefined,
            phone: contact.phone ?? undefined,
            email: contact.email ?? undefined,
          })),
      })),
      bankAccount: account.data
        ? {
            holder: account.data.holder,
            taxId: account.data.tax_id,
            bank: account.data.bank,
            accountType: account.data.account_type,
            accountNumber: account.data.account_number,
          }
        : undefined,
      links: (links.data ?? []).map((link) => ({
        id: link.id,
        label: link.label,
        url: link.url,
        description: link.description ?? undefined,
      })),
      notes: (notes.data ?? []).map((note) => ({ id: note.id, title: note.title, text: note.body })),
    };
  },

  async saveDirectoryGroup(id, input) {
    const supabase = await createSupabaseClient();
    const row = { title: input.title, email: input.email ?? null, phone: input.phone ?? null };
    const { error } =
      id === null
        ? await supabase.from("directory_groups").insert({ ...row, community_id: communityId, sort_order: 1000 })
        : await supabase.from("directory_groups").update(row).eq("id", id);
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async deleteDirectoryGroup(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("directory_groups").delete().eq("id", id);
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async saveDirectoryContact(groupId, id, input) {
    const supabase = await createSupabaseClient();
    const row = {
      name: input.name,
      role_title: input.role ?? null,
      unit_label: input.unitLabel ?? null,
      phone: input.phone ?? null,
      email: input.email ?? null,
    };
    const { error } =
      id === null
        ? await supabase
            .from("directory_contacts")
            .insert({ ...row, community_id: communityId, group_id: groupId, sort_order: 1000 })
        : await supabase.from("directory_contacts").update(row).eq("id", id);
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async deleteDirectoryContact(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("directory_contacts").delete().eq("id", id);
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async saveDirectoryLink(id, input) {
    const supabase = await createSupabaseClient();
    const row = { label: input.label, url: input.url, description: input.description ?? null };
    const { error } =
      id === null
        ? await supabase.from("directory_links").insert({ ...row, community_id: communityId, sort_order: 1000 })
        : await supabase.from("directory_links").update(row).eq("id", id);
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async deleteDirectoryLink(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("directory_links").delete().eq("id", id);
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async saveDirectoryNote(id, input) {
    const supabase = await createSupabaseClient();
    const row = { title: input.title, body: input.text };
    const { error } =
      id === null
        ? await supabase.from("directory_notes").insert({ ...row, community_id: communityId, sort_order: 1000 })
        : await supabase.from("directory_notes").update(row).eq("id", id);
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async deleteDirectoryNote(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("directory_notes").delete().eq("id", id);
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async saveBankAccount(input) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("directory_bank_accounts").upsert({
      community_id: communityId,
      holder: input.holder,
      tax_id: input.taxId,
      bank: input.bank,
      account_type: input.accountType,
      account_number: input.accountNumber,
    });
    return error ? changeError("cambiar la cuenta bancaria", error) : { ok: true };
  },

  async updateDirectoryGroupPhone(id, phone) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("update_directory_group_phone", { p_id: id, p_phone: phone ?? "" });
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async updateDirectoryContactBasics(id, input) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("update_directory_contact_basics", {
      p_id: id,
      p_role_title: input.role ?? "",
      p_unit_label: input.unitLabel ?? "",
      p_phone: input.phone ?? "",
    });
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async moveDirectoryContact(id, offset) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("move_directory_contact", { p_id: id, p_offset: offset });
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async updateDirectoryNoteText(id, text) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("update_directory_note_text", { p_id: id, p_body: text });
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async getToggleState() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .select("disabled_toggles, enabled_toggles, plan_toggles")
      .eq("community_id", communityId)
      .maybeSingle();
    if (error) fail("leer los módulos encendidos", error);
    return { disabled: data?.disabled_toggles ?? [], enabled: data?.enabled_toggles ?? [], plan: data?.plan_toggles };
  },

  async setToggleEnabled(key, enabled) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_toggle_enabled", { p_key: key, p_enabled: enabled });
    if (error) fail("cambiar el módulo", error);
  },

  async setPlanToggle(key, included) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_plan_toggle", { p_key: key, p_included: included });
    if (error) fail("cambiar el plan", error);
  },

  // * Solo para el modo demo: la sesión con Supabase lo lee en getCurrentMember().
  async isCommitteeResponsible(personId) {
    return (await this.getPeople()).some((person) => person.id === personId && person.committeeResponsible);
  },

  async setCommitteeResponsible(personId, responsible) {
    const supabase = await createSupabaseClient();
    // * Con RLS, sin permiso no falla: simplemente no cambia ninguna fila.
    const { data, error } = await supabase
      .from("people")
      .update({ committee_responsible: responsible })
      .eq("id", personId)
      .eq("role", "committee")
      .select("id");
    if (error) fail("cambiar los responsables del comité", error);
    return data.length ? { ok: true } : { ok: false, message: "Esa persona no es del comité." };
  },

  async setCommitteePosition(personId, position) {
    const supabase = await createSupabaseClient();
    // * Con RLS, sin permiso no falla: simplemente no cambia ninguna fila.
    const { data, error } = await supabase
      .from("people")
      .update({ committee_position: position })
      .eq("id", personId)
      .eq("role", "committee")
      .select("id");
    if (error) return changeError("guardar el cargo", error);
    return data.length ? { ok: true } : { ok: false, message: "Esa persona no es del comité." };
  },

  async getCommitteeMembers() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("committee_directory");
    if (error) fail("leer el comité", error);
    return (data ?? []).map((member) => ({
      personId: member.person_id,
      name: member.name,
      position: member.committee_position ?? undefined,
      form: toCommitteeForm(member.committee_form),
      unitLabel: member.unit_label ?? undefined,
      phone: member.phone ?? undefined,
    }));
  },

  async setCommitteeEmail(email) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_committee_email", { p_email: email ?? "" });
    return error ? changeError("guardar el correo del comité", error) : { ok: true };
  },

  // * RLS entrega solo las de la sesión: `personId` no hace falta.
  async getNotifications() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("notifications")
      .select("id, kind, data, created_at, read_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) fail("leer las notificaciones", error);
    return data.flatMap((row) => parseNotification(row) ?? []);
  },

  async markNotificationRead(id) {
    const supabase = await createSupabaseClient();
    const { data: row, error } = await supabase
      .from("notifications")
      .select("id, kind, data, created_at, read_at")
      .eq("id", id)
      .maybeSingle();
    if (error) fail("leer la notificación", error);
    if (!row) return null;
    if (!row.read_at) {
      const readAt = new Date().toISOString();
      const { error: updateError } = await supabase.from("notifications").update({ read_at: readAt }).eq("id", id);
      if (updateError) fail("marcar la notificación como leída", updateError);
      row.read_at = readAt;
    }
    return parseNotification(row);
  },

  async markAllNotificationsRead() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .is("read_at", null)
      .select("id");
    if (error) fail("marcar las notificaciones como leídas", error);
    return data.length;
  },

  async savePushDevice({ endpoint, p256dh, auth }) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("save_push_subscription", {
      p_endpoint: endpoint,
      p_p256dh: p256dh,
      p_auth: auth,
    });
    if (error) fail("activar los avisos en este dispositivo", error);
    return data;
  },

  async hasPushDevice(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("push_subscriptions").select("id").eq("id", id).maybeSingle();
    if (error) fail("leer los avisos de este dispositivo", error);
    return data !== null;
  },

  async deletePushDevice(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("delete_push_subscription", { p_id: id });
    if (error) fail("desactivar los avisos en este dispositivo", error);
  },

  async getPets({ unitId }) {
    const supabase = await createSupabaseClient();
    let query = supabase.from("pets").select(PET_COLUMNS).eq("community_id", communityId).eq("active", true);
    if (unitId) query = query.eq("unit_id", unitId);
    const { data, error } = await query.order("name");
    if (error) fail("leer las mascotas", error);
    return data.map(toPet);
  },

  async getPet(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("pets").select(PET_COLUMNS).eq("id", id).maybeSingle();
    if (error && error.code !== "22P02") fail("leer la mascota", error);
    return data ? toPet(data) : null;
  },

  async getLostPets() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("pets")
      .select(PET_COLUMNS)
      .eq("community_id", communityId)
      .eq("active", true)
      .not("lost_at", "is", null)
      .order("lost_at", { ascending: false });
    if (error) fail("leer las mascotas perdidas", error);
    return data.map(toPet);
  },

  async createPet(unitId, input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("pets")
      .insert({ community_id: communityId, unit_id: unitId, ...petRow(input) })
      .select("id")
      .single();
    return error ? changeError("registrar la mascota", error) : { ok: true, id: data.id };
  },

  async updatePet(id, input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("pets").update(petRow(input)).eq("id", id).select("id");
    if (error) return changeError("editar la mascota", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async addPetPhoto(petId, photo) {
    const supabase = await createSupabaseClient();
    try {
      await storePhoto(supabase, PETS_BUCKET, petId, photo, ({ path, thumbPath }) =>
        supabase.from("pet_photos").insert({
          community_id: communityId,
          pet_id: petId,
          storage_path: path,
          thumb_path: thumbPath,
          width: photo.width,
          height: photo.height,
          sort_order: photo.sortOrder,
        }),
      );
      return { ok: true };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "No se pudo subir la foto." };
    }
  },

  async deletePetPhoto(petId, photoId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("pet_photos")
      .delete()
      .eq("id", photoId)
      .eq("pet_id", petId)
      .select("storage_path, thumb_path");
    if (error) return changeError("quitar la foto", error);
    if (!data.length) return notAllowed;
    await removePhotoFiles(supabase, PETS_BUCKET, photoFiles(data));
    return { ok: true };
  },

  async getPetPhoto(photoId, thumb) {
    const supabase = await createSupabaseClient();
    const { data: photo } = await supabase
      .from("pet_photos")
      .select("storage_path, thumb_path")
      .eq("id", photoId)
      .maybeSingle();
    return photo ? downloadPhoto(supabase, PETS_BUCKET, photo, thumb) : null;
  },

  async setPetActive(id, active) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("pets").update({ active }).eq("id", id).select("id");
    if (error) return changeError(active ? "reactivar la mascota" : "dar de baja la mascota", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async reportLostPet(id, note) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("report_lost_pet", { p_id: id, p_note: note ?? "" });
    return error ? changeError("reportar la mascota perdida", error) : { ok: true };
  },

  async markPetFound(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("mark_pet_found", { p_id: id });
    return error ? changeError("marcar la mascota encontrada", error) : { ok: true };
  },

  async getAnnouncements() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("announcements")
      .select(ANNOUNCEMENT_COLUMNS)
      .eq("community_id", communityId)
      .not("published_at", "is", null)
      .order("published_at", { ascending: false })
      .limit(200);
    if (error) fail("leer los avisos", error);
    return data.map(toAnnouncement);
  },

  async getAnnouncement(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("announcements")
      .select(ANNOUNCEMENT_COLUMNS)
      .eq("id", id)
      .not("published_at", "is", null)
      .maybeSingle();
    if (error && error.code !== "22P02") fail("leer el aviso", error);
    return data ? toAnnouncement(data) : null;
  },

  async getAnnouncementAuthorId(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("announcements").select("author_id").eq("id", id).maybeSingle();
    if (error && error.code !== "22P02") fail("leer el aviso", error);
    return data?.author_id ?? null;
  },

  async createAnnouncement(input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("create_announcement", {
      p_kind: input.kind,
      p_unit_ids: input.unitIds,
      p_push: input.push,
      ...announcementArgs(input),
    });
    return error ? changeError("publicar el aviso", error) : { ok: true, id: data };
  },

  async addAnnouncementPhoto(id, photo) {
    const supabase = await createSupabaseClient();
    try {
      await storePhoto(supabase, ANNOUNCEMENTS_BUCKET, id, photo, ({ path, thumbPath }) =>
        supabase.from("announcement_photos").insert({
          community_id: communityId,
          announcement_id: id,
          storage_path: path,
          thumb_path: thumbPath,
          width: photo.width,
          height: photo.height,
          sort_order: photo.sortOrder,
        }),
      );
      return { ok: true };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "No se pudo subir la foto." };
    }
  },

  async setAnnouncementDocument(id, { name, bytes }) {
    const supabase = await createSupabaseClient();
    const path = `${communityId}/${id}/${crypto.randomUUID()}.pdf`;
    const { error: uploadError } = await supabase.storage
      .from(ANNOUNCEMENTS_BUCKET)
      .upload(path, bytes, { contentType: "application/pdf", upsert: false });
    if (uploadError) return { ok: false, message: "No se pudo subir el documento. Inténtalo de nuevo." };
    const { error } = await supabase.rpc("set_announcement_document", {
      p_id: id,
      p_path: path,
      p_name: name,
      p_bytes: bytes.length,
    });
    if (!error) return { ok: true };
    await removePhotoFiles(supabase, ANNOUNCEMENTS_BUCKET, [path]);
    return changeError("guardar el documento", error);
  },

  async publishAnnouncement(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("publish_announcement", { p_id: id });
    return error ? changeError("publicar el aviso", error) : { ok: true };
  },

  async updateAnnouncement(id, input) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("update_announcement", { p_id: id, ...announcementArgs(input) });
    return error ? changeError("corregir el aviso", error) : { ok: true };
  },

  async resolveAnnouncement(id, resolved) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("resolve_announcement", { p_id: id, p_resolved: resolved });
    return error ? changeError("cambiar el aviso", error) : { ok: true };
  },

  async deleteAnnouncement(id) {
    const supabase = await createSupabaseClient();
    // * Sus archivos se leen antes: al borrar el aviso se van los registros de las fotos.
    const { data: files } = await supabase
      .from("announcements")
      .select("document_path, announcement_photos(storage_path, thumb_path)")
      .eq("id", id)
      .maybeSingle();
    const { data, error } = await supabase.from("announcements").delete().eq("id", id).select("id");
    if (error) return changeError("borrar el aviso", error);
    if (!data.length) return notAllowed;
    if (files)
      await removePhotoFiles(supabase, ANNOUNCEMENTS_BUCKET, [
        ...photoFiles(files.announcement_photos),
        ...(files.document_path ? [files.document_path] : []),
      ]);
    return { ok: true };
  },

  async getAnnouncementPhoto(photoId, thumb) {
    const supabase = await createSupabaseClient();
    const { data: photo } = await supabase
      .from("announcement_photos")
      .select("storage_path, thumb_path")
      .eq("id", photoId)
      .maybeSingle();
    return photo ? downloadPhoto(supabase, ANNOUNCEMENTS_BUCKET, photo, thumb) : null;
  },

  async getAnnouncementDocument(id) {
    const supabase = await createSupabaseClient();
    const { data: row } = await supabase
      .from("announcements")
      .select("document_path, document_name")
      .eq("id", id)
      .maybeSingle();
    if (!row?.document_path || !row.document_name) return null;
    const { data: file } = await supabase.storage.from(ANNOUNCEMENTS_BUCKET).download(row.document_path);
    return file ? { bytes: new Uint8Array(await file.arrayBuffer()), name: row.document_name } : null;
  },

  async markAnnouncementRead(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("mark_announcement_read", { p_id: id });
    if (error && error.code !== "22P02") fail("marcar el aviso como leído", error);
  },

  async getAnnouncementReadCounts(ids) {
    if (!ids.length) return {};
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("announcement_read_counts", { p_ids: ids });
    if (error) fail("leer cuántas viviendas leyeron los avisos", error);
    return Object.fromEntries(
      data.map((row) => [row.announcement_id, { read: row.read_units, total: row.total_units }]),
    );
  },

  async getAnnouncementReaders(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("announcement_readers", { p_id: id });
    if (error) fail("leer quiénes leyeron el aviso", error);
    return data.map((row) => ({ name: row.person_name, unitLabel: row.unit_label, readAt: iso(row.read_at) }));
  },

  async getAnnouncementTemplates() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("announcement_templates")
      .select("id, kind, title, body, visible_days, push")
      .eq("community_id", communityId);
    if (error) fail("leer los avisos rápidos", error);
    return data
      .map(({ visible_days, kind, ...row }) => ({ ...row, kind: kind as AnnouncementKind, visibleDays: visible_days }))
      .toSorted((a, b) => a.title.localeCompare(b.title, config.locale));
  },

  async saveAnnouncementTemplate(input, id) {
    const supabase = await createSupabaseClient();
    const row = {
      kind: input.kind,
      title: input.title,
      body: input.body,
      visible_days: input.visibleDays,
      push: input.push,
    };
    const { data, error } = id
      ? await supabase.from("announcement_templates").update(row).eq("id", id).select("id")
      : await supabase
          .from("announcement_templates")
          .insert({ ...row, community_id: communityId })
          .select("id");
    if (error?.code === "23505") return { ok: false, message: duplicateMessages.announcementTemplate };
    if (error) fail("guardar el aviso rápido", error);
    // * Sin filas: ya no existe o RLS no lo deja (el perfil o el módulo cambiaron).
    return data.length ? { ok: true } : { ok: false, message: "El aviso rápido ya no existe." };
  },

  async deleteAnnouncementTemplate(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("announcement_templates").delete().eq("id", id).select("id");
    if (error) fail("borrar el aviso rápido", error);
    return data.length ? { ok: true } : { ok: false, message: "El aviso rápido ya no existe." };
  },

  async getLogbookEntries({ from, to }) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("logbook_entries")
      .select(LOGBOOK_COLUMNS)
      .eq("community_id", communityId)
      .gte("occurred_at", from)
      .lt("occurred_at", to)
      .order("occurred_at", { ascending: false })
      .limit(500);
    if (error) fail("leer el libro de novedades", error);
    return data.map(toLogbookEntry);
  },

  async getOpenLogbookComplaints() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("logbook_entries")
      .select(LOGBOOK_COLUMNS)
      .eq("community_id", communityId)
      .eq("status", "open")
      .order("occurred_at", { ascending: true })
      .limit(100);
    if (error) fail("leer los reclamos abiertos", error);
    return data.map(toLogbookEntry);
  },

  async getLogbookEntry(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("logbook_entries").select(LOGBOOK_COLUMNS).eq("id", id).maybeSingle();
    if (error && error.code !== "22P02") fail("leer el registro", error);
    return data ? toLogbookEntry(data) : null;
  },

  async addLogbookEntry(input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("add_logbook_entry", {
      p_kind: input.kind,
      p_occurred_at: input.occurredAt,
      p_activity: input.activity,
      p_notes: input.notes,
      // * La función acepta null: sin vivienda.
      p_unit_id: input.unitId as string,
    });
    return error ? changeError("anotar en el libro", error) : { ok: true, id: data };
  },

  async addLogbookPhoto(id, photo) {
    const supabase = await createSupabaseClient();
    try {
      await storePhoto(supabase, LOGBOOK_BUCKET, id, photo, ({ path, thumbPath }) =>
        supabase.from("logbook_photos").insert({
          community_id: communityId,
          entry_id: id,
          storage_path: path,
          thumb_path: thumbPath,
          width: photo.width,
          height: photo.height,
          sort_order: photo.sortOrder,
        }),
      );
      return { ok: true };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "No se pudo subir la foto." };
    }
  },

  async correctLogbookEntry(id, input) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("correct_logbook_entry", {
      p_id: id,
      p_activity: input.activity,
      p_notes: input.notes,
      p_unit_id: input.unitId as string,
    });
    return error ? changeError("corregir el registro", error) : { ok: true };
  },

  async answerLogbookComplaint(id, { response, close }) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("answer_logbook_complaint", {
      p_id: id,
      p_response: response,
      p_close: close,
    });
    return error ? changeError("responder el reclamo", error) : { ok: true };
  },

  async getLogbookPhoto(photoId, thumb) {
    const supabase = await createSupabaseClient();
    const { data: photo } = await supabase
      .from("logbook_photos")
      .select("storage_path, thumb_path")
      .eq("id", photoId)
      .maybeSingle();
    return photo ? downloadPhoto(supabase, LOGBOOK_BUCKET, photo, thumb) : null;
  },

  async getLogbookPhrases() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("logbook_phrases")
      .select("id, text, notes")
      .eq("community_id", communityId)
      .order("text");
    if (error) fail("leer las frases rápidas", error);
    return data;
  },

  async saveLogbookPhrase({ text, notes }, id) {
    const supabase = await createSupabaseClient();
    const { data, error } = id
      ? await supabase.from("logbook_phrases").update({ text, notes }).eq("id", id).select("id")
      : await supabase.from("logbook_phrases").insert({ text, notes, community_id: communityId }).select("id");
    if (error?.code === "23505") return { ok: false, message: duplicateMessages.logbookPhrase };
    if (error) fail("guardar la frase rápida", error);
    return data.length ? { ok: true } : { ok: false, message: "La frase rápida ya no existe." };
  },

  async deleteLogbookPhrase(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("logbook_phrases").delete().eq("id", id).select("id");
    if (error) fail("borrar la frase rápida", error);
    return data.length ? { ok: true } : { ok: false, message: "La frase rápida ya no existe." };
  },

  // * Con RLS, el personal lee todas y cada vecino solo las suyas.
  async getParcels({ viewer, own, status, from, to }) {
    const supabase = await createSupabaseClient();
    let query = supabase.from("parcels").select(PARCEL_COLUMNS).eq("community_id", communityId);
    if (status) query = query.eq("status", status);
    if (from) query = query.gte("received_at", from.toISOString());
    if (to) query = query.lt("received_at", to.toISOString());
    // * Para un vecino ya lo hace RLS; quien ve todas debe pedirlo.
    if (own && viewer.manager)
      query = query.or(
        [
          `recipient_id.eq.${viewer.id}`,
          ...viewer.holderUnitIds.map((unitId) => `and(for_holders.is.true,unit_id.eq.${unitId})`),
        ].join(","),
      );
    const { data, error } = await query.order("received_at", { ascending: false });
    if (error) fail("leer las encomiendas", error);
    return data.map(toParcel);
  },

  async getParcel(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("parcels").select(PARCEL_COLUMNS).eq("id", id).maybeSingle();
    if (error && error.code !== "22P02") fail("leer la encomienda", error);
    return data ? toParcel(data) : null;
  },

  async registerParcel(input, expectedId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("register_parcel", {
      p_unit_id: input.unitId,
      p_recipient_id: orNull(input.recipientId),
      p_recipient_name: orNull(input.recipientName),
      p_packages: input.packages,
      p_courier: input.courier,
      p_courier_other: orNull(input.courierOther),
      p_description: orNull(input.description),
      p_fragile: input.fragile,
      p_refrigerated: input.refrigerated,
      p_expected_id: expectedId,
      p_letter: input.letter,
    });
    return error ? changeError("registrar la encomienda", error) : { ok: true, id: data };
  },

  async setParcelPhoto(id, photo) {
    const supabase = await createSupabaseClient();
    try {
      await storePhoto(supabase, PARCELS_BUCKET, id, photo, ({ path, thumbPath }) =>
        supabase.rpc("set_parcel_photo", {
          p_id: id,
          p_path: path,
          p_thumb_path: thumbPath as string,
          p_width: photo.width,
          p_height: photo.height,
        }),
      );
      return { ok: true };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "No se pudo subir la foto." };
    }
  },

  async getParcelPhoto(id, _viewer, thumb) {
    const supabase = await createSupabaseClient();
    const { data } = await supabase.from("parcels").select("photo_path, photo_thumb_path").eq("id", id).maybeSingle();
    return data?.photo_path
      ? downloadPhoto(
          supabase,
          PARCELS_BUCKET,
          { storage_path: data.photo_path, thumb_path: data.photo_thumb_path },
          thumb,
        )
      : null;
  },

  async correctParcel(id, recipient) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("correct_parcel", {
      p_id: id,
      p_unit_id: recipient.unitId,
      p_recipient_id: orNull(recipient.recipientId),
      p_recipient_name: orNull(recipient.recipientName),
    });
    return error ? changeError("corregir la encomienda", error) : { ok: true };
  },

  async rejectParcel(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("reject_parcel", { p_id: id });
    return error ? changeError("avisar que no es tuya", error) : { ok: true };
  },

  async authorizeParcel(id, authorized) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("authorize_parcel", {
      p_id: id,
      p_name: orNull(authorized?.name),
      p_rut: orNull(authorized?.rut),
      p_foreign_id: orNull(authorized?.foreignId),
    });
    return error ? changeError("guardar la autorización", error) : { ok: true };
  },

  async deliverParcel(id, personId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("deliver_parcel", { p_id: id, p_person_id: personId ?? undefined });
    return error ? changeError("entregar la encomienda", error) : { ok: true };
  },

  async noteParcelDelivery(id, note) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("note_parcel_delivery", { p_id: id, p_note: note ?? "" });
    return error ? changeError("guardar la nota", error) : { ok: true };
  },

  async closeParcel(id, reason, note) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("close_parcel", { p_id: id, p_reason: reason, p_note: note });
    return error ? changeError("cerrar la encomienda", error) : { ok: true };
  },

  async getExpectedParcels({ personId }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("expected_parcels")
      .select("id, unit_id, person_id, courier, courier_other, expected_on, letter, instruction, note")
      .eq("community_id", communityId);
    if (personId) query = query.eq("person_id", personId);
    const { data, error } = await query;
    if (error) fail("leer las encomiendas esperadas", error);
    return data.map((row) => ({
      id: row.id,
      unitId: row.unit_id,
      personId: row.person_id,
      courier: row.courier,
      courierOther: row.courier_other ?? undefined,
      expectedOn: row.expected_on,
      letter: row.letter,
      instruction: row.instruction as ParcelInstruction,
      note: row.note ?? undefined,
    }));
  },

  async addExpectedParcel(input, personId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("expected_parcels").insert({
      community_id: communityId,
      unit_id: input.unitId,
      person_id: personId,
      courier: input.courier,
      courier_other: input.courierOther ?? null,
      expected_on: input.expectedOn,
      letter: input.letter,
      instruction: input.instruction,
      note: input.note ?? null,
    });
    return error ? changeError("anunciar la encomienda", error) : { ok: true };
  },

  async deleteExpectedParcel(id, personId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("expected_parcels").delete().eq("id", id).eq("person_id", personId);
    return error ? changeError("quitar el anuncio", error) : { ok: true };
  },

  async refuseExpectedParcel(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("refuse_expected_parcel", { p_expected_id: id });
    return error ? changeError("registrar que no se recibió", error) : { ok: true };
  },

  async getParcelSettings() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .select("parcel_reminder_days, parcel_admin_alert_days")
      .eq("community_id", communityId)
      .maybeSingle();
    if (error) fail("leer los avisos de encomiendas", error);
    return data
      ? { reminderDays: data.parcel_reminder_days, adminAlertDays: data.parcel_admin_alert_days }
      : DEFAULT_PARCEL_SETTINGS;
  },

  async setParcelSettings({ reminderDays, adminAlertDays }) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .update({ parcel_reminder_days: reminderDays, parcel_admin_alert_days: adminAlertDays })
      .eq("community_id", communityId)
      .select("community_id");
    if (error) return changeError("cambiar los avisos de encomiendas", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async getDowntime() {
    const supabase = await createSupabaseClient();
    // * Con una función: la tabla la lee solo el super administrador (tiene la clave del enlace).
    const { data, error } = await supabase.rpc("public_downtime", { p_community: communityId }).maybeSingle();
    if (error) fail("leer el modo mantención", error);
    return data
      ? {
          id: data.id,
          startsAt: data.starts_at,
          endsAt: data.ends_at,
          noticeDays: data.notice_days,
          reason: data.reason,
        }
      : null;
  },

  async getDowntimeAccessKey() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("downtimes")
      .select("access_key")
      .or(`ends_at.is.null,ends_at.gt.${new Date().toISOString()}`)
      .order("starts_at")
      .limit(1)
      .maybeSingle();
    if (error) fail("leer el enlace de acceso", error);
    return data?.access_key ?? null;
  },

  async isDowntimeKeyValid(key) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("downtime_key_valid", { p_community: communityId, p_key: key });
    if (error) fail("revisar el enlace de acceso", error);
    return data === true;
  },

  async scheduleDowntime({ startsAt, endsAt, noticeDays, reason }) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("schedule_downtime", {
      p_starts_at: startsAt,
      p_ends_at: endsAt,
      p_notice_days: noticeDays,
      p_reason: reason ?? "",
    });
    return error ? downtimeError("programar la mantención", error) : { ok: true };
  },

  async startDowntime(reason) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("start_downtime", { p_reason: reason ?? "" });
    return error ? downtimeError("encender el modo mantención", error) : { ok: true };
  },

  async endDowntime() {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("end_downtime");
    return error ? downtimeError("apagar el modo mantención", error) : { ok: true };
  },

  async cancelDowntime() {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("cancel_downtime");
    return error ? downtimeError("cancelar la mantención", error) : { ok: true };
  },

  async getPetNotifications() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("notification_settings").select("pets").maybeSingle();
    if (error) fail("leer tus avisos", error);
    return data?.pets ?? true;
  },

  async setPetNotifications(_personId, enabled) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_own_pet_notifications", { p_enabled: enabled });
    return error ? changeError("guardar tus avisos", error) : { ok: true };
  },

  async getWallNotifications() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("notification_settings").select("wall").maybeSingle();
    if (error) fail("leer tus avisos", error);
    return data?.wall ?? true;
  },

  async setWallNotifications(_personId, enabled) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_own_wall_notifications", { p_enabled: enabled });
    return error ? changeError("guardar tus avisos", error) : { ok: true };
  },

  async getConciergeRoster() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("concierge_roster");
    if (error) fail("leer la lista de conserjes", error);
    return data.map((row) => ({
      id: row.id,
      name: row.name,
      pending: row.pending,
      hasPin: row.has_pin,
      lockedUntil: row.locked_until ? iso(row.locked_until) : null,
      hasPasskey: row.has_passkey,
    }));
  },

  async getConciergeShift() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("current_concierge_shift");
    if (error) fail("leer el turno", error);
    const [row] = data;
    return row
      ? { id: row.id, conciergeId: row.concierge_id, name: row.name, pending: row.pending, endsAt: iso(row.ends_at) }
      : null;
  },

  async startConciergeShift(conciergeId, pin) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("start_concierge_shift", { p_concierge_id: conciergeId, p_pin: pin });
    if (error) return changeError("empezar el turno", error) as { ok: false; message: string };
    return toShiftResult(data);
  },

  async registerConciergeReplacement(input, pin) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("register_concierge_replacement", {
      p_rut: input.rut,
      p_first_name: input.firstName,
      p_last_name: input.lastName,
      p_pin: pin,
    });
    if (error) return conciergeError("registrarte", error) as { ok: false; message: string };
    return toShiftResult(data);
  },

  async endConciergeShift() {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("end_concierge_shift");
    if (error) fail("terminar el turno", error);
  },

  async getConciergeNames() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("concierge_names");
    if (error) fail("leer los nombres de los conserjes", error);
    return Object.fromEntries(data.map((row) => [row.id, row.name]));
  },

  async getConcierges() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("list_concierges");
    if (error) fail("leer los conserjes", error);
    return data.map((row) => ({
      id: row.id,
      rut: row.rut,
      firstName: row.first_name,
      lastName: row.last_name,
      status: row.status as Concierge["status"],
      hasPin: row.has_pin,
      lockedUntil: row.locked_until ? iso(row.locked_until) : null,
      createdAt: iso(row.created_at),
      hasPasskey: row.has_passkey,
    }));
  },

  async createConcierge(input) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("create_concierge", {
      p_rut: input.rut,
      p_first_name: input.firstName,
      p_last_name: input.lastName,
    });
    return error ? conciergeError("agregar al conserje", error) : { ok: true };
  },

  async updateConcierge(id, input) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("update_concierge", {
      p_id: id,
      p_rut: input.rut,
      p_first_name: input.firstName,
      p_last_name: input.lastName,
    });
    return error ? conciergeError("editar al conserje", error) : { ok: true };
  },

  async reviewConcierge(id, approve) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("review_concierge", { p_id: id, p_approved: approve });
    return error ? conciergeError("revisar el reemplazo", error) : { ok: true };
  },

  async setConciergeActive(id, active) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_concierge_active", { p_id: id, p_active: active });
    return error ? conciergeError(active ? "reactivar al conserje" : "dar de baja al conserje", error) : { ok: true };
  },

  async resetConciergePin(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("reset_concierge_pin", { p_id: id });
    return error ? conciergeError("restablecer el PIN", error) : { ok: true };
  },

  async getConciergeSettings() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .select("concierge_pin_length, concierge_shift_times")
      .eq("community_id", communityId)
      .maybeSingle();
    if (error) fail("leer la configuración del turno", error);
    if (!data) return DEFAULT_CONCIERGE_SETTINGS;
    return {
      pinLength: isPinLength(data.concierge_pin_length)
        ? data.concierge_pin_length
        : DEFAULT_CONCIERGE_SETTINGS.pinLength,
      // * Postgres devuelve "08:00:00": la app trabaja con "08:00".
      shiftTimes: data.concierge_shift_times.map((time) => time.slice(0, 5)),
    };
  },

  async setConciergeSettings(settings) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_concierge_settings", {
      p_pin_length: settings.pinLength,
      p_shift_times: settings.shiftTimes,
    });
    return error ? changeError("cambiar la configuración del turno", error) : { ok: true };
  },

  async getBoothTerm() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .select("booth_term")
      .eq("community_id", communityId)
      .maybeSingle();
    if (error) fail("leer el nombre del personal de la caseta", error);
    return isBoothTerm(data?.booth_term) ? data.booth_term : DEFAULT_BOOTH_TERM;
  },

  async setBoothTerm(term) {
    const supabase = await createSupabaseClient();
    // * RLS: solo la administración y el super administrador editan la configuración (si no, 0 filas).
    const { data, error } = await supabase
      .from("community_settings")
      .update({ booth_term: term })
      .eq("community_id", communityId)
      .select("community_id");
    if (error) return changeError("cambiar el nombre del personal de la caseta", error);
    return data?.length ? { ok: true } : { ok: false, message: "No tienes permiso para cambiarlo." };
  },

  async getUnidentifiedConciergeActions(days) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("unidentified_concierge_actions", { p_days: days });
    if (error) fail("contar las acciones sin identificar", error);
    return data ?? 0;
  },

  async createConciergePasskeyRequest(conciergeId, purpose) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("create_concierge_passkey_request", {
      p_concierge_id: conciergeId,
      p_purpose: purpose,
    });
    if (error) return passkeyError("preparar el QR", error) as { ok: false; message: string };
    const result = (data ?? {}) as { ok?: boolean; id?: string; expiresAt?: string; message?: string };
    return result.ok && result.id && result.expiresAt
      ? { ok: true, id: result.id, expiresAt: iso(result.expiresAt) }
      : { ok: false, message: result.message ?? "No pudimos preparar el QR." };
  },

  async getConciergePasskeyRequestStatus(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("concierge_passkey_request_status", { p_id: id });
    if (error) fail("revisar la huella", error);
    return toPasskeyStatus(data);
  },

  async getConciergePasskeyRequest(id) {
    const { data, error } = await createSupabaseAdminClient().rpc("concierge_passkey_request", { p_id: id });
    // * 22P02: lo que venía en el enlace no es un id.
    if (error?.code === "22P02") return null;
    if (error) fail("leer el QR de la huella", error);
    return data ? toPasskeyRequest(id, data) : null;
  },

  async completeConciergePasskeyRegistration(id, credential) {
    const { error } = await createSupabaseAdminClient().rpc("complete_concierge_passkey_registration", {
      p_id: id,
      p_credential_id: credential.id,
      p_public_key: credential.publicKey,
      p_sign_count: credential.signCount,
      p_transports: credential.transports,
    });
    return error ? passkeyError("registrar la huella", error) : { ok: true };
  },

  async completeConciergePasskeyVerification(id, credentialId, signCount) {
    const { error } = await createSupabaseAdminClient().rpc("complete_concierge_passkey_verification", {
      p_id: id,
      p_credential_id: credentialId,
      p_sign_count: signCount,
    });
    return error ? passkeyError("revisar la huella", error) : { ok: true };
  },

  async removeConciergePasskey(conciergeId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("remove_concierge_passkey", { p_id: conciergeId });
    return error ? passkeyError("quitar la huella", error) : { ok: true };
  },
};

/**
 * Errores de la huella: los de la base ya están en español y le sirven al conserje (QR vencido, huella de otro).
 * Una credencial repetida es la de otro conserje en el mismo celular.
 */
function passkeyError(what: string, error: { code?: string; message: string }): ChangeResult {
  if (error.code === "23505") return { ok: false, message: "Esa huella ya está registrada para otro conserje." };
  if (error.code === "P0002" || error.code === "42501") return { ok: false, message: error.message };
  return changeError(what, error);
}

/** Lo que responde concierge_passkey_request_status() (jsonb). */
function toPasskeyStatus(data: unknown): ConciergePasskeyRequestStatus {
  const row = (data ?? {}) as Record<string, string | null | undefined>;
  if (row.status === "done" && (row.purpose === "register" || row.purpose === "verify") && row.conciergeId)
    return {
      status: "done",
      purpose: row.purpose,
      shiftId: row.shiftId ?? null,
      conciergeId: row.conciergeId,
      name: row.name ?? "",
    };
  return { status: row.status === "pending" ? "pending" : "expired" };
}

/** Lo que responde concierge_passkey_request() (jsonb). */
function toPasskeyRequest(id: string, data: unknown): ConciergePasskeyRequest {
  const row = data as {
    purpose: ConciergePasskeyRequest["purpose"];
    challenge: string;
    conciergeId: string;
    firstName: string;
    name: string;
    status: ConciergePasskeyRequest["status"];
    credential: { id: string; publicKey: string; signCount: number; transports: string[] | null } | null;
  };
  return {
    id,
    purpose: row.purpose,
    challenge: row.challenge,
    conciergeId: row.conciergeId,
    firstName: row.firstName,
    name: row.name,
    status: row.status,
    credential: row.credential && { ...row.credential, transports: row.credential.transports ?? [] },
  };
}

/** Lo que responden start_concierge_shift() y register_concierge_replacement() (jsonb). */
function toShiftResult(data: unknown): ConciergeShiftResult {
  const result = (data ?? {}) as { ok?: boolean; shiftId?: string; name?: string; message?: string };
  if (result.ok && result.shiftId && result.name) return { ok: true, shiftId: result.shiftId, name: result.name };
  return { ok: false, message: result.message ?? "No se pudo empezar el turno." };
}

/** Un RUT repetido en los conserjes no es "una persona" (people): mensaje propio. */
function conciergeError(what: string, error: { code?: string; message: string }): ChangeResult {
  if (error.code === "23505") return { ok: false, message: duplicateMessages.concierge };
  return changeError(what, error);
}
