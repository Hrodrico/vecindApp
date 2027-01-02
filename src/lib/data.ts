import { connection } from "next/server";
import { cache } from "react";
import { activeSite } from "@/sites";
import { committeeContacts } from "@/lib/committee";
import { administrationEmail, boothPhone, COMMITTEE_GROUP_KEY, committeeEmail } from "@/lib/directory";
import { contractedToggles, resolveToggles, type Contracted, type PlanKey } from "@/lib/features";
import type { ReservationsRequest } from "@/lib/parking";
import { livingPeople } from "@/lib/residents";
import type {
  AppNotification,
  Downtime,
  HouseholdMember,
  SecureLogin,
  SecureLoginUsage,
  MaintenanceComment,
  MaintenanceInput,
  MaintenancePhotoKind,
  MaintenanceRequest,
  MaintenanceStatusChange,
  AuditEntry,
  BankAccount,
  BusySlot,
  CommunityDirectory,
  CommunityLinkInput,
  CommunityNoteInput,
  ContactBasicsInput,
  FrequentVisitor,
  FrequentVisitorInput,
  ContactGroupInput,
  ContactInput,
  Member,
  Membership,
  ParkingReservation,
  Person,
  PersonInput,
  Resident,
  Unit,
  UpcomingEvent,
  Vehicle,
  VisitorEntry,
  VisitorEntryInput,
  VisitorPass,
  WorkPermit,
  WorkPermitInput,
  VisitorPassInput,
  WallPost,
  WallTag,
  ParkingRules,
} from "@/types/content";
import type { PostInput, UpcomingEventInput } from "@/lib/wall";
import type { CommitteeForm, FeatureKey, ModuleKey, ToggleKey } from "@/types/site";
import type {
  CloudUsage,
  Concierge,
  ConciergeInput,
  ConciergeKind,
  ConciergePasskeyCredential,
  ConciergePasskeyPurpose,
  ConciergePasskeyRequest,
  ConciergePasskeyRequestStatus,
  ConciergeRosterEntry,
  ConciergeSettings,
  ConciergeShift,
  OwnDirectorySettings,
  RetentionSettings,
} from "@/types/content";
import { provider } from "@/lib/provider";
import type {
  AuditQuery,
  ChangeResult,
  ConciergeShiftResult,
  DataStore,
  FrequentVisitorActor,
  FrequentVisitorQuery,
  MaintenanceQuery,
  MaintenanceViewer,
  NewPhoto,
  NewWallPhoto,
  Belongings,
  PersonMove,
  ReserveResult,
  VisitorEntryQuery,
  VisitorPassQuery,
  WorkPermitActor,
  WallPostQuery,
  WallWriter,
} from "./store/types";
import type { BoothTerm } from "@/lib/booth-terms";

/**
 * Capa de acceso a datos: única puerta a viviendas, residentes y reservas.
 *
 * * En modo demo (y en los tests) usa el almacenamiento en memoria; si no, el proveedor (lib/provider.ts) con la
 * * sesión del usuario, donde la base decide qué puede ver cada uno. Las firmas son las mismas en ambos casos.
 */
const { store, system } = provider;

export type {
  AuditQuery,
  ChangeResult,
  ConciergeShiftResult,
  DataStore,
  FrequentVisitorActor,
  FrequentVisitorQuery,
  MaintenanceQuery,
  MaintenanceViewer,
  NewPhoto,
  NewWallPhoto,
  PersonMove,
  ReserveResult,
  VisitorEntryQuery,
  WallPostQuery,
  WallWriter,
};

export function getUnits(): Promise<Unit[]> {
  return store.getUnits();
}

export function getUnit(id: string): Promise<Unit | undefined> {
  return store.getUnit(id);
}

export function setUnitExterior(unitId: string, exterior: boolean): Promise<ChangeResult> {
  return store.setUnitExterior(unitId, exterior);
}

/** Marca la vivienda como arrendada (sale lo del dueño) o deja de estarlo, si no vive un arrendatario. */
export function setUnitRented(unitId: string, rented: boolean): Promise<ChangeResult> {
  return store.setUnitRented(unitId, rented);
}

/** Residentes y personal del condominio. Con Supabase, solo el personal los ve todos. */
export function getResidents(): Promise<Resident[]> {
  return store.getResidents();
}

// * Mantención de vecinos (administración y super administrador). Las reglas viven en lib/residents.ts.

export function getPeople(): Promise<Person[]> {
  return store.getPeople();
}

/** Las mismas personas, solo con las viviendas donde viven: el dueño de una arrendada no recibe lo de la casa. */
export async function getLivingPeople(): Promise<Person[]> {
  const [people, units] = await Promise.all([store.getPeople(), store.getUnits()]);
  return livingPeople(people, units);
}

/** Nombre corto de quienes viven en cada vivienda (ver `canManagePlates`): sin RUT, correo ni teléfono. */
export function getUnitShortNames(): Promise<{ unitId: string; name: string }[]> {
  return store.getUnitShortNames();
}

/** Con `unitId`, solo las de esa vivienda: así no se lee el condominio entero para mostrar una casa. */
export function getVehicles(options?: { unitId?: string }): Promise<Vehicle[]> {
  return store.getVehicles(options);
}

/** Sin `membership`: una cuenta de personal, que no vive en el condominio. */
export function createPerson(input: PersonInput, membership?: Membership): Promise<ChangeResult & { id?: string }> {
  return store.createPerson(input, membership);
}

/** Último ingreso a la app de cada persona (id → fecha ISO); solo lo ve el super administrador. */
export function getLastSignIns(): Promise<Record<string, string>> {
  return store.getLastSignIns();
}

export function updatePerson(personId: string, input: PersonInput): Promise<ChangeResult> {
  return store.updatePerson(personId, input);
}

export function getOwnPhone(personId: string): Promise<string | undefined> {
  return store.getOwnPhone(personId);
}

export function updateOwnPhone(personId: string, phone: string): Promise<ChangeResult> {
  return store.updateOwnPhone(personId, phone);
}

export function setPersonActive(personId: string, active: boolean): Promise<ChangeResult> {
  return store.setPersonActive(personId, active);
}

/** Ids de las personas bloqueadas (solo para el super administrador; al resto, vacío). */
export function getBlockedPeople(): Promise<string[]> {
  return store.getBlockedPeople();
}

export function isBlocked(personId: string): Promise<boolean> {
  return store.isBlocked(personId);
}

export function setPersonBlocked(personId: string, blocked: boolean): Promise<ChangeResult> {
  return store.setPersonBlocked(personId, blocked);
}

export function setMembership(personId: string, membership: Membership): Promise<ChangeResult> {
  return store.setMembership(personId, membership);
}

/** Sale de esa vivienda, con los vehículos y las mascotas indicados, y sigue en la app. */
export function removeMembership(
  personId: string,
  unitId: string,
  belongings: Belongings = { vehicleIds: [], petIds: [] },
): Promise<ChangeResult> {
  return store.removeMembership(personId, unitId, belongings);
}

/** Se fue del condominio: lo da de baja, y salen de esa vivienda los vehículos y las mascotas indicados. */
export function retirePerson(personId: string, unitId: string, belongings: Belongings): Promise<ChangeResult> {
  return store.retirePerson(personId, unitId, belongings);
}

export function movePerson(personId: string, move: PersonMove): Promise<ChangeResult> {
  return store.movePerson(personId, move);
}

export function addVehicle(unitId: string, plate: string): Promise<ChangeResult> {
  return store.addVehicle(unitId, plate);
}

export function deleteVehicle(vehicleId: string): Promise<ChangeResult> {
  return store.deleteVehicle(vehicleId);
}

// * Mantención. Las reglas viven en lib/maintenance.ts; quién ve qué, en RLS (o `viewer` en el modo demo).

export function getMaintenanceRequests(
  query: MaintenanceQuery,
): Promise<{ requests: MaintenanceRequest[]; total: number }> {
  return store.getMaintenanceRequests(query);
}

export function getMaintenanceRequest(id: string, viewer: MaintenanceViewer): Promise<MaintenanceRequest | null> {
  return store.getMaintenanceRequest(id, viewer);
}

export function createMaintenanceRequest(
  input: MaintenanceInput,
  reporter: { id: string; name: string },
): Promise<string> {
  return store.createMaintenanceRequest(input, reporter);
}

export function addMaintenancePhoto(
  requestId: string,
  photo: NewPhoto,
  kind: MaintenancePhotoKind = "report",
): Promise<void> {
  return store.addMaintenancePhoto(requestId, photo, kind);
}

export function setMaintenanceSupport(requestId: string, personId: string, supported: boolean): Promise<ChangeResult> {
  return store.setMaintenanceSupport(requestId, personId, supported);
}

export function addMaintenanceComment(
  requestId: string,
  body: MaintenanceComment["body"],
  author: { id: string; name: string; manager: boolean },
): Promise<ChangeResult> {
  return store.addMaintenanceComment(requestId, body, author);
}

export function editOwnMaintenance(
  requestId: string,
  personId: string,
  input: Pick<MaintenanceInput, "title" | "description" | "category" | "priority">,
): Promise<ChangeResult> {
  return store.editOwnMaintenance(requestId, personId, input);
}

export function withdrawOwnMaintenance(requestId: string, personId: string): Promise<ChangeResult> {
  return store.withdrawOwnMaintenance(requestId, personId);
}

export function confirmMaintenance(
  requestId: string,
  answer: { ok: boolean; note?: string },
  actor: { id: string; name: string; manager: boolean },
): Promise<ChangeResult> {
  return store.confirmMaintenance(requestId, answer, actor);
}

export function getMaintenanceReporterEmail(requestId: string): Promise<string | null> {
  return store.getMaintenanceReporterEmail(requestId);
}

export function getAdministrationEmails(): Promise<string[]> {
  return store.getAdministrationEmails();
}

export function getContactChangeConciergeEmails(): Promise<string[]> {
  return store.getContactChangeConciergeEmails();
}

export function getLoginPasskeyEnabled(): Promise<boolean> {
  return store.getLoginPasskeyEnabled();
}

export function getSecureLogins(): Promise<Record<string, SecureLogin>> {
  return store.getSecureLogins();
}

export function getSecureLoginUsage(): Promise<SecureLoginUsage> {
  return store.getSecureLoginUsage();
}

export function resetSecureLogin(personId: string): Promise<ChangeResult> {
  return store.resetSecureLogin(personId);
}

/** Personas activas de una vivienda (certificado de residencia). Con Supabase, solo de la vivienda propia. */
export function getHousehold(unitId: string): Promise<HouseholdMember[]> {
  return store.getHousehold(unitId);
}

export function getMaintenancePhoto(
  photoId: string,
  thumb = false,
): Promise<{ bytes: Uint8Array; type: string } | null> {
  return store.getMaintenancePhoto(photoId, thumb);
}

export function changeMaintenanceStatus(
  id: string,
  change: MaintenanceStatusChange,
  author: { name: string },
): Promise<ChangeResult> {
  return store.changeMaintenanceStatus(id, change, author);
}

export function updateMaintenanceDetails(
  id: string,
  details: Pick<MaintenanceInput, "category" | "priority" | "scope" | "unitId">,
): Promise<ChangeResult> {
  return store.updateMaintenanceDetails(id, details);
}

/**
 * * Todas las pendientes que ve `viewer` (para el aviso de la gestión en el inicio: urgentes y vencidas).
 * * Un condominio tiene pocas a la vez: alcanza con una sola página grande.
 */
export async function getPendingMaintenance(viewer: MaintenanceViewer): Promise<MaintenanceRequest[]> {
  const { requests } = await store.getMaintenanceRequests({
    viewer,
    statuses: ["open", "in_progress"],
    page: 1,
    perPage: 500,
  });
  return requests;
}

/** Auditoría: solo el super administrador (ver lib/audit.ts para describir cada cambio). */
export function getAuditLog(query: AuditQuery): Promise<{ entries: AuditEntry[]; total: number }> {
  return store.getAuditLog(query);
}

/** Quién inició sesión y sus viviendas. Una vez por petición: varias partes de la página lo piden. */
export const getCurrentMember = cache((): Promise<Member | null> => store.getCurrentMember());

/** Reservas que terminan después de `from` (en curso y futuras), sin las canceladas. */
export function getParkingReservations(options: { from: Date; unitId?: string }): Promise<ParkingReservation[]> {
  return store.getParkingReservations(options);
}

/**
 * ! Horarios ocupados de todos los estacionamientos, sin decir de quién son: lo único que un
 * ! vecino puede saber de las reservas de otras viviendas.
 */
export function getBusySlots(from: Date): Promise<BusySlot[]> {
  return store.getBusySlots(from);
}

/**
 * Valida y guarda las reservas de una vivienda en un mismo horario: todas o ninguna. En la base de datos, la
 * restricción de exclusión impide además que dos vecinos tomen el mismo estacionamiento a la vez.
 */
export function reserveParkingSpots(
  request: ReservationsRequest & { residentId: string },
  now: Date,
): Promise<ReserveResult> {
  return store.reserveParkingSpots(request, now);
}

/**
 * Cancela una reserva de la vivienda. Si aún no empieza se anula; si está en curso, se libera
 * desde ahora (queda en el historial con su hora real de término). Devuelve false si no es suya.
 */
export function cancelParkingReservation(id: string, unitId: string, now: Date): Promise<boolean> {
  return store.cancelParkingReservation(id, unitId, now);
}

/**
 * Conserjería o administración cancela (si es futura) o libera (si está en curso) la reserva de
 * cualquier vivienda. Devuelve la reserva como era antes, para avisar a quien la hizo; null si no se pudo.
 * ! Quien llama debe validar el permiso `parking:cancel-any`; con Supabase, la base lo vuelve a validar.
 */
export function staffCancelParkingReservation(id: string, now: Date): Promise<ParkingReservation | null> {
  return store.staffCancelParkingReservation(id, now);
}

/** Ingresos de visitas (más recientes primero). Con Supabase, un vecino solo ve los de su vivienda. */
export function getVisitorEntries(options: VisitorEntryQuery): Promise<VisitorEntry[]> {
  return store.getVisitorEntries(options);
}

/** Lo que ve la vivienda de sus visitas: la base no le entrega RUT, documento, teléfono ni notas. */
export function getUnitVisitorEntries(unitId: string, from: Date): Promise<VisitorEntry[]> {
  return store.getUnitVisitorEntries(unitId, from);
}

/** Reglas de reserva de estacionamientos: una vez por petición (las usan el formulario, el inicio y las visitas). */
export const getParkingRules = cache((): Promise<ParkingRules> => store.getParkingRules());

/** Registra el ingreso de una visita. `reservationId`: la reserva que ocupa, para liberarla al salir. */
export function registerVisitorEntry(
  input: VisitorEntryInput & { reservationId?: string; frequentVisitorId?: string; visitorPassId?: string },
  now: Date,
): Promise<VisitorEntry> {
  return store.registerVisitorEntry(input, now);
}

// * Acceso previo. Las reglas viven en lib/visitor-passes.ts; quién ve y quién autoriza, en la base.

export function getVisitorPasses(query: VisitorPassQuery): Promise<VisitorPass[]> {
  return store.getVisitorPasses(query);
}

export function createVisitorPass(
  input: VisitorPassInput,
  personId: string,
  today: string,
): Promise<ChangeResult & { id?: string }> {
  return store.createVisitorPass(input, personId, today);
}

export function cancelVisitorPass(id: string): Promise<ChangeResult> {
  return store.cancelVisitorPass(id);
}

// * Permiso por obra. Las reglas viven en lib/work-permits.ts; quién ve y quién puede, en la base.

export function getWorkPermits(query: { unitId?: string } = {}): Promise<WorkPermit[]> {
  return store.getWorkPermits(query);
}

export function createWorkPermit(input: WorkPermitInput, actor: WorkPermitActor, now: Date): Promise<ChangeResult> {
  return store.createWorkPermit(input, actor, now);
}

export function closeWorkPermit(
  id: string,
  reason: string | undefined,
  actor: WorkPermitActor,
  now: Date,
): Promise<ChangeResult> {
  return store.closeWorkPermit(id, reason, actor, now);
}

export function extendWorkPermit(id: string, until: string, actor: WorkPermitActor, now: Date): Promise<ChangeResult> {
  return store.extendWorkPermit(id, until, actor, now);
}

// * Visitas frecuentes (libro rojo). Las reglas viven en lib/frequent-visitors.ts; quién ve qué, en RLS.

export function getFrequentVisitors(query: FrequentVisitorQuery): Promise<FrequentVisitor[]> {
  return store.getFrequentVisitors(query);
}

export function requestFrequentVisitor(
  input: FrequentVisitorInput,
  actor: FrequentVisitorActor,
): Promise<ChangeResult & { id?: string }> {
  return store.requestFrequentVisitor(input, actor);
}

export function addFrequentVisitorPlate(id: string, plate: string, actor: FrequentVisitorActor): Promise<ChangeResult> {
  return store.addFrequentVisitorPlate(id, plate, actor);
}

export function removeFrequentVisitorPlate(plateId: string): Promise<ChangeResult> {
  return store.removeFrequentVisitorPlate(plateId);
}

export function removeFrequentVisitor(id: string, actor: FrequentVisitorActor): Promise<ChangeResult> {
  return store.removeFrequentVisitor(id, actor);
}

export function reviewFrequentVisitor(
  id: string,
  approve: boolean,
  note: string | undefined,
  actor: FrequentVisitorActor,
): Promise<ChangeResult> {
  return store.reviewFrequentVisitor(id, approve, note, actor);
}

export function getFrequentVisitorLimit(): Promise<number> {
  return store.getFrequentVisitorLimit();
}

export function setFrequentVisitorLimit(limit: number): Promise<ChangeResult> {
  return store.setFrequentVisitorLimit(limit);
}

/** Cuánto se guarda cada dato personal antes de borrarse solo. */
export function getRetentionSettings(): Promise<RetentionSettings> {
  return store.getRetentionSettings();
}

export function setRetentionSettings(settings: RetentionSettings): Promise<ChangeResult> {
  return store.setRetentionSettings(settings);
}

/** Lo que muestra la página pública de privacidad. Siempre en la petición: los plazos los cambia la administración. */
export async function getPublicPrivacyNotice() {
  await connection();
  return store.getPublicPrivacyNotice();
}
export const setPrivacyContact: DataStore["setPrivacyContact"] = (contact) => store.setPrivacyContact(contact);
export const getPrivacyNoticeRead: DataStore["getPrivacyNoticeRead"] = (personId) =>
  store.getPrivacyNoticeRead(personId);
export const readPrivacyNotice: DataStore["readPrivacyNotice"] = (personId, version) =>
  store.readPrivacyNotice(personId, version);
export const readConciergePrivacyNotice: DataStore["readConciergePrivacyNotice"] = (version) =>
  store.readConciergePrivacyNotice(version);
export const getPrivacyReadSummary: DataStore["getPrivacyReadSummary"] = (version) =>
  store.getPrivacyReadSummary(version);

export const getCertificateIssuer: DataStore["getCertificateIssuer"] = () => store.getCertificateIssuer();
export const setCertificateIssuer: DataStore["setCertificateIssuer"] = (issuer) => store.setCertificateIssuer(issuer);
export const getCertificateSignature: DataStore["getCertificateSignature"] = () => store.getCertificateSignature();
export const setCertificateSignature: DataStore["setCertificateSignature"] = (signature) =>
  store.setCertificateSignature(signature);
export const getCertificateLogo: DataStore["getCertificateLogo"] = () => store.getCertificateLogo();
export const setCertificateLogo: DataStore["setCertificateLogo"] = (logo) => store.setCertificateLogo(logo);
export const issueResidenceCertificate: DataStore["issueResidenceCertificate"] = (input) =>
  store.issueResidenceCertificate(input);
export const getIssuedCertificates: DataStore["getIssuedCertificates"] = (limit) => store.getIssuedCertificates(limit);
export const getUnitCertificates: DataStore["getUnitCertificates"] = (unitId) => store.getUnitCertificates(unitId);
export const getCertificateDocument: DataStore["getCertificateDocument"] = (certificateId, personId) =>
  store.getCertificateDocument(certificateId, personId);

/** La verificación pública del QR: sin sesión y siempre en la petición. */
export async function verifyResidenceCertificate(code: string) {
  await connection();
  return store.verifyResidenceCertificate(code);
}

/** Indicadores de los últimos 12 meses que el perfil puede ver. */
export const getIndicators: DataStore["getIndicators"] = (actor, now) => store.getIndicators(actor, now);

/** "Tu vivienda": lo de quien mira, en el mes en curso y en el anterior. */
export const getMyIndicators: DataStore["getMyIndicators"] = (viewer, now) => store.getMyIndicators(viewer, now);

/** Indicadores favoritos de la persona, para su inicio. */
export const getIndicatorFavorites: DataStore["getIndicatorFavorites"] = (personId) =>
  store.getIndicatorFavorites(personId);
export const setIndicatorFavorite: DataStore["setIndicatorFavorite"] = (personId, key, favorite) =>
  store.setIndicatorFavorite(personId, key, favorite);

/** Espacio usado en la nube (base y fotos), para el super administrador. */
export function getCloudUsage(): Promise<CloudUsage | null> {
  return store.getCloudUsage();
}

/** Último ingreso con esa patente o ese RUT: para completar los datos de una visita frecuente. */
export function findLastVisitor(query: {
  plate?: string;
  rut?: string;
  foreignId?: string;
}): Promise<VisitorEntry | null> {
  return store.findLastVisitor(query);
}

/**
 * Ocupación de una visita que llega sin reserva a un estacionamiento de visitas (la registra el
 * personal a nombre de la vivienda). Quien llama valida el permiso `visitors:manage`.
 */
export function createVisitorOccupancy(input: {
  unitId: string;
  spotId: string;
  personId: string;
  startsAt: Date;
  endsAt: Date;
  countsTowardLimit: boolean;
}): Promise<{ ok: true; reservationId: string } | { ok: false; reason: "taken" }> {
  return store.createVisitorOccupancy(input);
}

/** Registra la salida y libera la reserva en curso que ocupaba. null si no existe o ya salió. */
export function registerVisitorExit(id: string, now: Date): Promise<{ released: boolean } | null> {
  return store.registerVisitorExit(id, now);
}

/**
 * Extiende el plazo de una visita que sigue dentro (la reserva que ocupa termina en `until`).
 * Quien llama valida el permiso `visitors:manage` y calcula `until` con `extendedStay()`.
 */
export function extendVisitorStay(
  id: string,
  until: Date,
  note: string | undefined,
  now: Date,
): Promise<"ok" | "taken" | "not-found"> {
  return store.extendVisitorStay(id, until, note, now);
}

// * Muro. Quién puede publicar, moderar o comentar lo validan las Server Actions (lib/roles.ts) y,
// * con Supabase, la base lo vuelve a validar con RLS y toma el autor de la sesión.

export function getWallTags(): Promise<WallTag[]> {
  return store.getWallTags();
}

export function createWallTag(name: string): Promise<void> {
  return store.createWallTag(name);
}

export function updateWallTag(id: string, changes: { name?: string; active?: boolean }): Promise<void> {
  return store.updateWallTag(id, changes);
}

export function deleteWallTag(id: string): Promise<void> {
  return store.deleteWallTag(id);
}

export function getWallTagUsage(): Promise<Record<string, number>> {
  return store.getWallTagUsage();
}

/** Una página del muro y el total de publicaciones (para el paginador). */
export function getWallPosts(options: WallPostQuery): Promise<{ posts: WallPost[]; total: number }> {
  return store.getWallPosts(options);
}

export function getWallPost(postId: string, viewerId: string): Promise<WallPost | null> {
  return store.getWallPost(postId, viewerId);
}

/** `notify`: al publicarla llega una notificación a todo el condominio (salvo "No avisar a todos"). */
export function createWallPost(input: PostInput, writer: WallWriter, notify = true): Promise<string> {
  return store.createWallPost(input, writer, notify);
}

export function addWallPhoto(postId: string, photo: NewWallPhoto): Promise<void> {
  return store.addWallPhoto(postId, photo);
}

export function publishWallPost(postId: string): Promise<void> {
  return store.publishWallPost(postId);
}

export function updateWallPost(postId: string, input: PostInput): Promise<void> {
  return store.updateWallPost(postId, input);
}

export function deleteWallPhotos(photoIds: string[]): Promise<void> {
  return store.deleteWallPhotos(photoIds);
}

export function reorderWallPhotos(postId: string, photoIds: string[]): Promise<void> {
  return store.reorderWallPhotos(postId, photoIds);
}

export function getWallPostAuthorId(postId: string): Promise<string | null> {
  return store.getWallPostAuthorId(postId);
}

export function getWallCommentAuthorId(commentId: string): Promise<string | null> {
  return store.getWallCommentAuthorId(commentId);
}

export function deleteWallPost(postId: string): Promise<void> {
  return store.deleteWallPost(postId);
}

export function getWallPhoto(photoId: string, thumb = false): Promise<{ bytes: Uint8Array; type: string } | null> {
  return store.getWallPhoto(photoId, thumb);
}

export function setWallLike(postId: string, personId: string, liked: boolean): Promise<void> {
  return store.setWallLike(postId, personId, liked);
}

export function addWallComment(postId: string, body: string, writer: WallWriter): Promise<void> {
  return store.addWallComment(postId, body, writer);
}

export function deleteWallComment(commentId: string): Promise<void> {
  return store.deleteWallComment(commentId);
}

export function getUpcomingEvents(): Promise<UpcomingEvent[]> {
  return store.getUpcomingEvents();
}

export function createUpcomingEvent(input: UpcomingEventInput): Promise<void> {
  return store.createUpcomingEvent(input);
}

export function deleteUpcomingEvent(id: string): Promise<void> {
  return store.deleteUpcomingEvent(id);
}

/**
 * Módulos encendidos: los contratados en `config.modules` que nadie apagó desde la app.
 * Apagar un módulo lo oculta y bloquea su uso, pero conserva sus datos (ej: reservas).
 */
export async function getEnabledModules(): Promise<Record<ModuleKey, boolean>> {
  return (await getToggles()).modules;
}

/** Secciones encendidas: contratadas, no apagadas y con su módulo encendido. */
export async function getEnabledFeatures(): Promise<Record<FeatureKey, boolean>> {
  return (await getToggles()).features;
}

async function getToggles() {
  const { disabled, enabled, plan } = await store.getToggleState();
  return resolveToggles(contractedToggles(activeSite.config, plan), disabled, enabled);
}

/** Módulos y secciones que el condominio contrató, encendidos o no (ver `contractedToggles`). */
export async function getContractedToggles(): Promise<Contracted> {
  return contractedToggles(activeSite.config, (await store.getToggleState()).plan);
}

/** Contrata o quita un módulo o sección. Solo el super administrador (`plan:manage`). */
export function setPlanToggle(key: PlanKey, included: boolean): Promise<void> {
  return store.setPlanToggle(key, included);
}

/** Solo en modo demo; con Supabase viene en `getCurrentMember()`. */
export function isCommitteeResponsible(personId: string): Promise<boolean> {
  return store.isCommitteeResponsible(personId);
}

export function setCommitteeResponsible(personId: string, responsible: boolean): Promise<ChangeResult> {
  return store.setCommitteeResponsible(personId, responsible);
}

/** Cargo de un integrante del comité: validarlo antes con `parseCommitteePosition()`. */
export function setCommitteePosition(personId: string, position: string | null): Promise<ChangeResult> {
  return store.setCommitteePosition(personId, position);
}

export function getOwnDirectorySettings(personId: string): Promise<OwnDirectorySettings> {
  return store.getOwnDirectorySettings(personId);
}

/** La forma del cargo de quien es del comité: validarla antes con `parseCommitteeForm()`. */
export function setOwnCommitteeForm(personId: string, form: CommitteeForm | null): Promise<ChangeResult> {
  return store.setOwnCommitteeForm(personId, form);
}

export function setOwnDirectoryPhone(personId: string, visible: boolean): Promise<ChangeResult> {
  return store.setOwnDirectoryPhone(personId, visible);
}

/** Enciende o apaga un módulo o una sección. La clave debe venir validada con `isContractedToggle`. */
export function setToggleEnabled(key: ToggleKey, enabled: boolean): Promise<void> {
  return store.setToggleEnabled(key, enabled);
}

/** Correo del grupo del comité en el directorio: copia de las solicitudes si "Copia al comité" está encendida. */
export async function getCommitteeEmail(): Promise<string | null> {
  return committeeEmail(await store.getCommunityDirectory());
}

/** Correo de la administración en el directorio, el que ya ven los vecinos en Comunidad. */
export async function getAdministrationContactEmail(): Promise<string | null> {
  return administrationEmail(await store.getCommunityDirectory());
}

/** Teléfono de la caseta en el directorio, el que ya ven los vecinos en Comunidad. */
export async function getBoothPhone(): Promise<string | null> {
  return boothPhone(await store.getCommunityDirectory());
}

export function setCommitteeEmail(email: string | null): Promise<ChangeResult> {
  return store.setCommitteeEmail(email);
}

/**
 * Directorio de la comunidad: contactos, cuenta para pagos, enlaces e información útil.
 * ! Tiene nombres, teléfonos y la cuenta bancaria: con Supabase, solo lo leen los miembros del condominio.
 */
export async function getCommunityDirectory(): Promise<CommunityDirectory> {
  const [directory, members] = await Promise.all([store.getCommunityDirectory(), store.getCommitteeMembers()]);
  // * El comité sale de Vecinos (perfil Comité y su cargo), nunca de contactos escritos a mano.
  return {
    ...directory,
    groups: directory.groups.map((group) =>
      group.key === COMMITTEE_GROUP_KEY
        ? { ...group, fromPeople: true, contacts: committeeContacts(members, activeSite.config.committee.positions) }
        : group,
    ),
  };
}

/**
 * * Edición del directorio (Administración → Directorio). Las Server Actions revisan antes el permiso
 * * con `directoryAccess()`; con Supabase, la base lo vuelve a exigir.
 */
export function saveDirectoryGroup(id: string | null, input: ContactGroupInput): Promise<ChangeResult> {
  return store.saveDirectoryGroup(id, input);
}

export function deleteDirectoryGroup(id: string): Promise<ChangeResult> {
  return store.deleteDirectoryGroup(id);
}

export function saveDirectoryContact(groupId: string, id: string | null, input: ContactInput): Promise<ChangeResult> {
  return store.saveDirectoryContact(groupId, id, input);
}

export function deleteDirectoryContact(id: string): Promise<ChangeResult> {
  return store.deleteDirectoryContact(id);
}

export function saveDirectoryLink(id: string | null, input: CommunityLinkInput): Promise<ChangeResult> {
  return store.saveDirectoryLink(id, input);
}

export function deleteDirectoryLink(id: string): Promise<ChangeResult> {
  return store.deleteDirectoryLink(id);
}

export function saveDirectoryNote(id: string | null, input: CommunityNoteInput): Promise<ChangeResult> {
  return store.saveDirectoryNote(id, input);
}

export function deleteDirectoryNote(id: string): Promise<ChangeResult> {
  return store.deleteDirectoryNote(id);
}

export function saveBankAccount(input: BankAccount): Promise<ChangeResult> {
  return store.saveBankAccount(input);
}

export function updateDirectoryGroupPhone(id: string, phone: string | undefined): Promise<ChangeResult> {
  return store.updateDirectoryGroupPhone(id, phone);
}

export function updateDirectoryContactBasics(id: string, input: ContactBasicsInput): Promise<ChangeResult> {
  return store.updateDirectoryContactBasics(id, input);
}

export function moveDirectoryContact(id: string, offset: -1 | 1): Promise<ChangeResult> {
  return store.moveDirectoryContact(id, offset);
}

export function updateDirectoryNoteText(id: string, text: string): Promise<ChangeResult> {
  return store.updateDirectoryNoteText(id, text);
}

/**
 * Notificaciones de la persona de la sesión, de la más nueva a la más antigua. Una vez por petición: las piden
 * la campana del header y la página.
 */
export const getNotifications = cache((personId: string): Promise<AppNotification[]> =>
  store.getNotifications(personId),
);

export function markNotificationRead(id: string, personId: string): Promise<AppNotification | null> {
  return store.markNotificationRead(id, personId);
}

export function markAllNotificationsRead(personId: string): Promise<number> {
  return store.markAllNotificationsRead(personId);
}

/** Avisos al celular: los dispositivos de la persona de la sesión. */
export const savePushDevice: DataStore["savePushDevice"] = (device) => store.savePushDevice(device);
export const hasPushDevice: DataStore["hasPushDevice"] = (id) => store.hasPushDevice(id);
export const deletePushDevice: DataStore["deletePushDevice"] = (id) => store.deletePushDevice(id);

export function getWallNotifications(personId: string): Promise<boolean> {
  return store.getWallNotifications(personId);
}

export function setWallNotifications(personId: string, enabled: boolean): Promise<ChangeResult> {
  return store.setWallNotifications(personId, enabled);
}

/**
 * * Conserje de turno. El turno de este equipo de la caseta viaja en cada petición (cookie → cabecera): estas
 * * funciones no lo reciben.
 */
export function getConciergeRoster(): Promise<ConciergeRosterEntry[]> {
  return store.getConciergeRoster();
}

/** El turno abierto en este equipo; una vez por petición (header, aviso y páginas). */
export const getConciergeShift = cache((): Promise<ConciergeShift | null> => store.getConciergeShift());

export function startConciergeShift(conciergeId: string, pin: string): Promise<ConciergeShiftResult> {
  return store.startConciergeShift(conciergeId, pin);
}

export function registerConciergeReplacement(input: ConciergeInput, pin: string): Promise<ConciergeShiftResult> {
  return store.registerConciergeReplacement(input, pin);
}

export function endConciergeShift(): Promise<void> {
  return store.endConciergeShift();
}

export function getConciergeNames(): Promise<Record<string, string>> {
  return store.getConciergeNames();
}

export function getConcierges(): Promise<Concierge[]> {
  return store.getConcierges();
}

export function createConcierge(input: ConciergeInput, kind: ConciergeKind): Promise<ChangeResult> {
  return store.createConcierge(input, kind);
}

export function updateConcierge(id: string, input: ConciergeInput, kind: ConciergeKind): Promise<ChangeResult> {
  return store.updateConcierge(id, input, kind);
}

export const setConciergePhoto: DataStore["setConciergePhoto"] = (id, photo) => store.setConciergePhoto(id, photo);
export const getConciergePhoto: DataStore["getConciergePhoto"] = (id, manager) => store.getConciergePhoto(id, manager);
export const getConciergesOnDuty: DataStore["getConciergesOnDuty"] = () => store.getConciergesOnDuty();

export const getConciergeShiftHistory: DataStore["getConciergeShiftHistory"] = (range) =>
  store.getConciergeShiftHistory(range);

export function reviewConcierge(id: string, approve: boolean): Promise<ChangeResult> {
  return store.reviewConcierge(id, approve);
}

export function setConciergeActive(id: string, active: boolean): Promise<ChangeResult> {
  return store.setConciergeActive(id, active);
}

export function resetConciergePin(id: string): Promise<ChangeResult> {
  return store.resetConciergePin(id);
}

export const getConciergeSettings = cache((): Promise<ConciergeSettings> => store.getConciergeSettings());

export function setConciergeSettings(settings: ConciergeSettings): Promise<ChangeResult> {
  return store.setConciergeSettings(settings);
}

export const getWorkInsurance: DataStore["getWorkInsurance"] = () => store.getWorkInsurance();
export const setWorkInsurance: DataStore["setWorkInsurance"] = (insurance) => store.setWorkInsurance(insurance);

/** Cómo llama el condominio al personal de la caseta: una vez por petición (lo usan muchos textos). */
export const getBoothTerm = cache((): Promise<BoothTerm> => store.getBoothTerm());

export function setBoothTerm(term: BoothTerm): Promise<ChangeResult> {
  return store.setBoothTerm(term);
}

export function getUnidentifiedConciergeActions(days: number): Promise<number> {
  return store.getUnidentifiedConciergeActions(days);
}

/**
 * * Huella de cada conserje: la caseta pide el QR y espera; el celular del conserje (sin sesión) lee la solicitud y,
 * * con la firma ya verificada (lib/concierge-passkeys.ts), la completa: esas tres son tareas del sistema.
 */
export function createConciergePasskeyRequest(conciergeId: string, purpose: ConciergePasskeyPurpose) {
  return store.createConciergePasskeyRequest(conciergeId, purpose);
}

export function getConciergePasskeyRequestStatus(id: string): Promise<ConciergePasskeyRequestStatus> {
  return store.getConciergePasskeyRequestStatus(id);
}

export function getConciergePasskeyRequest(id: string): Promise<ConciergePasskeyRequest | null> {
  return system.getConciergePasskeyRequest(id);
}

export function completeConciergePasskeyRegistration(
  id: string,
  credential: ConciergePasskeyCredential,
): Promise<ChangeResult> {
  return system.completeConciergePasskeyRegistration(id, credential);
}

export function completeConciergePasskeyVerification(
  id: string,
  credentialId: string,
  signCount: number,
): Promise<ChangeResult> {
  return system.completeConciergePasskeyVerification(id, credentialId, signCount);
}

export function removeConciergePasskey(conciergeId: string): Promise<ChangeResult> {
  return store.removeConciergePasskey(conciergeId);
}

export { demoDefaultResident, demoResidentByUnit, demoStaffMember } from "./store/memory";
export { resetMemoryStore as resetStoreForTests } from "./store/memory";

/**
 * * Censo de mascotas: la vivienda ve y mantiene las suyas; el personal, el censo completo; y todo el condominio,
 * * las perdidas. Con Supabase lo decide RLS; las páginas igual filtran con `canViewPet()`.
 */
export const getPets: DataStore["getPets"] = (query) => store.getPets(query);
export const getPet: DataStore["getPet"] = (id) => store.getPet(id);
export const getLostPets: DataStore["getLostPets"] = () => store.getLostPets();
export const createPet: DataStore["createPet"] = (unitId, input, managedBy) =>
  store.createPet(unitId, input, managedBy);
export const updatePet: DataStore["updatePet"] = (id, input) => store.updatePet(id, input);
export const addPetPhoto: DataStore["addPetPhoto"] = (petId, photo) => store.addPetPhoto(petId, photo);
export const deletePetPhoto: DataStore["deletePetPhoto"] = (petId, photoId) => store.deletePetPhoto(petId, photoId);
export const getPetPhoto: DataStore["getPetPhoto"] = (photoId, thumb) => store.getPetPhoto(photoId, thumb);
export const setPetActive: DataStore["setPetActive"] = (id, active) => store.setPetActive(id, active);
export const reportLostPet: DataStore["reportLostPet"] = (id, note, reporter) =>
  store.reportLostPet(id, note, reporter);
export const markPetFound: DataStore["markPetFound"] = (id) => store.markPetFound(id);
/** Avisos a la casa de una mascota. */
export const getPetNotices: DataStore["getPetNotices"] = (query) => store.getPetNotices(query);
export const sendPetNotice: DataStore["sendPetNotice"] = (petId, input, senderId) =>
  store.sendPetNotice(petId, input, senderId);
export const answerPetNotice: DataStore["answerPetNotice"] = (id, answer, person) =>
  store.answerPetNotice(id, answer, person);
export const closePetNotice: DataStore["closePetNotice"] = (id) => store.closePetNotice(id);
/** Baja con autorización de las mascotas que registró la administración. */
export const getPetRemovals: DataStore["getPetRemovals"] = (query) => store.getPetRemovals(query);
export const requestPetRemoval: DataStore["requestPetRemoval"] = (petId, input, person) =>
  store.requestPetRemoval(petId, input, person);
export const reviewPetRemoval: DataStore["reviewPetRemoval"] = (id, approve, reply, actorId) =>
  store.reviewPetRemoval(id, approve, reply, actorId);
export const setPetManaged: DataStore["setPetManaged"] = (petId, managed, actorId) =>
  store.setPetManaged(petId, managed, actorId);
export const getPetReports: DataStore["getPetReports"] = () => store.getPetReports();
export const getRecentPetReports: DataStore["getRecentPetReports"] = () => store.getRecentPetReports();
export const reportPet: DataStore["reportPet"] = (input, photo, reporterId) =>
  store.reportPet(input, photo, reporterId);
export const closePetReport: DataStore["closePetReport"] = (id, outcome, actorId) =>
  store.closePetReport(id, outcome, actorId);
export const getPetReportPhoto: DataStore["getPetReportPhoto"] = (id, thumb) => store.getPetReportPhoto(id, thumb);
export const sendPetReminder: DataStore["sendPetReminder"] = (species, actorId) =>
  store.sendPetReminder(species, actorId);
export const getPetNotifications: DataStore["getPetNotifications"] = (personId) => store.getPetNotifications(personId);
export const setPetNotifications: DataStore["setPetNotifications"] = (personId, enabled) =>
  store.setPetNotifications(personId, enabled);

/**
 * * Encomiendas: el personal ve todas; cada vecino, solo las suyas (nunca las del resto de la casa). Con Supabase lo
 * * decide RLS y en el modo demo, `canViewParcel()` en el almacenamiento.
 */
export const getParcels: DataStore["getParcels"] = (query) => store.getParcels(query);
export const getParcel: DataStore["getParcel"] = (id, viewer) => store.getParcel(id, viewer);
export const registerParcel: DataStore["registerParcel"] = (input, expectedId) =>
  store.registerParcel(input, expectedId);
export const setParcelPhoto: DataStore["setParcelPhoto"] = (id, photo) => store.setParcelPhoto(id, photo);
export const getParcelPhoto: DataStore["getParcelPhoto"] = (id, viewer, thumb) =>
  store.getParcelPhoto(id, viewer, thumb);
export const correctParcel: DataStore["correctParcel"] = (id, recipient) => store.correctParcel(id, recipient);
export const rejectParcel: DataStore["rejectParcel"] = (id) => store.rejectParcel(id);
export const authorizeParcel: DataStore["authorizeParcel"] = (id, authorized) => store.authorizeParcel(id, authorized);
export const deliverParcel: DataStore["deliverParcel"] = (id, personId) => store.deliverParcel(id, personId);
export const noteParcelDelivery: DataStore["noteParcelDelivery"] = (id, note) => store.noteParcelDelivery(id, note);
export const closeParcel: DataStore["closeParcel"] = (id, reason, note) => store.closeParcel(id, reason, note);
export const getExpectedParcels: DataStore["getExpectedParcels"] = (query) => store.getExpectedParcels(query);
export const addExpectedParcel: DataStore["addExpectedParcel"] = (input, personId) =>
  store.addExpectedParcel(input, personId);
export const deleteExpectedParcel: DataStore["deleteExpectedParcel"] = (id, personId) =>
  store.deleteExpectedParcel(id, personId);
export const refuseExpectedParcel: DataStore["refuseExpectedParcel"] = (id) => store.refuseExpectedParcel(id);
/** Modo mantención: la en curso o la próxima programada. Una lectura por petición (la usa getSession()). */
export const getDowntime = cache(async (): Promise<Downtime | null> => {
  // * Depende de la hora: siempre en la petición (el modo demo compara con `new Date()`).
  await connection();
  return store.getDowntime();
});
export const getDowntimeAccessKey: DataStore["getDowntimeAccessKey"] = () => store.getDowntimeAccessKey();
export const isDowntimeKeyValid: DataStore["isDowntimeKeyValid"] = (key) => store.isDowntimeKeyValid(key);
export const scheduleDowntime: DataStore["scheduleDowntime"] = (input) => store.scheduleDowntime(input);
export const startDowntime: DataStore["startDowntime"] = (reason) => store.startDowntime(reason);
export const endDowntime: DataStore["endDowntime"] = () => store.endDowntime();
export const cancelDowntime: DataStore["cancelDowntime"] = () => store.cancelDowntime();
export const getParcelSettings: DataStore["getParcelSettings"] = () => store.getParcelSettings();
export const setParcelSettings: DataStore["setParcelSettings"] = (settings) => store.setParcelSettings(settings);

/** * Avisos de la conserjería y la administración (módulo "announcements"). Los permisos los revisa cada acción. */
export const getAnnouncements: DataStore["getAnnouncements"] = (viewer) => store.getAnnouncements(viewer);
export const getAnnouncement: DataStore["getAnnouncement"] = (id, viewer) => store.getAnnouncement(id, viewer);
export const getAnnouncementAuthorId: DataStore["getAnnouncementAuthorId"] = (id) => store.getAnnouncementAuthorId(id);
export const createAnnouncement: DataStore["createAnnouncement"] = (input, author) =>
  store.createAnnouncement(input, author);
export const addAnnouncementPhoto: DataStore["addAnnouncementPhoto"] = (id, photo) =>
  store.addAnnouncementPhoto(id, photo);
export const setAnnouncementDocument: DataStore["setAnnouncementDocument"] = (id, document) =>
  store.setAnnouncementDocument(id, document);
export const publishAnnouncement: DataStore["publishAnnouncement"] = (id) => store.publishAnnouncement(id);
export const updateAnnouncement: DataStore["updateAnnouncement"] = (id, input) => store.updateAnnouncement(id, input);
export const resolveAnnouncement: DataStore["resolveAnnouncement"] = (id, resolved) =>
  store.resolveAnnouncement(id, resolved);
export const deleteAnnouncement: DataStore["deleteAnnouncement"] = (id) => store.deleteAnnouncement(id);
export const getAnnouncementPhoto: DataStore["getAnnouncementPhoto"] = (photoId, thumb) =>
  store.getAnnouncementPhoto(photoId, thumb);
export const getAnnouncementDocument: DataStore["getAnnouncementDocument"] = (id) => store.getAnnouncementDocument(id);
export const markAnnouncementRead: DataStore["markAnnouncementRead"] = (id, personId) =>
  store.markAnnouncementRead(id, personId);
export const getAnnouncementReadCounts: DataStore["getAnnouncementReadCounts"] = (ids) =>
  store.getAnnouncementReadCounts(ids);
export const getAnnouncementReaders: DataStore["getAnnouncementReaders"] = (id) => store.getAnnouncementReaders(id);
export const getAnnouncementTemplates: DataStore["getAnnouncementTemplates"] = () => store.getAnnouncementTemplates();
export const saveAnnouncementTemplate: DataStore["saveAnnouncementTemplate"] = (input, id) =>
  store.saveAnnouncementTemplate(input, id);
export const deleteAnnouncementTemplate: DataStore["deleteAnnouncementTemplate"] = (id) =>
  store.deleteAnnouncementTemplate(id);

// * Libro de novedades de la caseta.
export const getLogbookEntries: DataStore["getLogbookEntries"] = (range) => store.getLogbookEntries(range);
export const getOpenLogbookComplaints: DataStore["getOpenLogbookComplaints"] = () => store.getOpenLogbookComplaints();
export const getLogbookEntry: DataStore["getLogbookEntry"] = (id) => store.getLogbookEntry(id);
export const addLogbookEntry: DataStore["addLogbookEntry"] = (input, author) => store.addLogbookEntry(input, author);
export const addLogbookPhoto: DataStore["addLogbookPhoto"] = (id, photo) => store.addLogbookPhoto(id, photo);
export const correctLogbookEntry: DataStore["correctLogbookEntry"] = (id, input) =>
  store.correctLogbookEntry(id, input);
export const answerLogbookComplaint: DataStore["answerLogbookComplaint"] = (id, answer, responder) =>
  store.answerLogbookComplaint(id, answer, responder);
export const getLogbookPhoto: DataStore["getLogbookPhoto"] = (photoId, thumb) => store.getLogbookPhoto(photoId, thumb);
export const getLogbookPhrases: DataStore["getLogbookPhrases"] = () => store.getLogbookPhrases();
export const saveLogbookPhrase: DataStore["saveLogbookPhrase"] = (phrase, id) => store.saveLogbookPhrase(phrase, id);
export const deleteLogbookPhrase: DataStore["deleteLogbookPhrase"] = (id) => store.deleteLogbookPhrase(id);
