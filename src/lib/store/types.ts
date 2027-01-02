import type { IndicatorData, IndicatorMineRow, IndicatorViewer } from "@/lib/indicators";
import type { Actor } from "@/lib/roles";
import type { AnnouncementViewer } from "@/lib/announcements";
import type { LogbookCorrection } from "@/lib/logbook";
import type { PlanKey } from "@/lib/features";
import type { PushDevice } from "@/lib/push";
import type { ParcelSettings, ParcelViewer } from "@/lib/parcels";
import type { ReservationError, ReservationsRequest } from "@/lib/parking";
import type { UploadedPhoto } from "@/lib/photos";
import type { PostInput, UpcomingEventInput } from "@/lib/wall";
import type { PetNoticeInput } from "@/lib/pet-notices";
import type { PetRemovalInput } from "@/lib/pet-removals";
import type { PetReminderSpecies, PetReportInput } from "@/lib/pet-reports";
import type {
  PrivacyContact,
  PrivacyReadSummary,
  PublicPrivacyNotice,
  CertificateDocument,
  CertificateIssuer,
  CertificateImage,
  CertificateVerification,
  IssuedCertificate,
  UnitCertificate,
  AppNotification,
  Downtime,
  DowntimeInput,
  HouseholdMember,
  SecureLogin,
  SecureLoginUsage,
  MaintenancePhotoKind,
  MaintenanceInput,
  MaintenanceRequest,
  MaintenanceScope,
  MaintenanceStatus,
  MaintenanceStatusChange,
  Pet,
  PetInput,
  PetNotice,
  PetNoticeAnswer,
  PetRemoval,
  PetReport,
  PetReportOutcome,
  AuditAction,
  AuditEntry,
  BusySlot,
  BankAccount,
  CommitteeMember,
  OwnDirectorySettings,
  CommunityDirectory,
  CommunityLinkInput,
  CommunityNoteInput,
  FrequentVisitor,
  FrequentVisitorInput,
  FrequentVisitorStatus,
  ContactBasicsInput,
  ContactGroupInput,
  ContactInput,
  Member,
  Membership,
  ParkingReservation,
  Person,
  PersonInput,
  Resident,
  Unit,
  UnitRelation,
  UpcomingEvent,
  VisitorEntry,
  VisitorEntryInput,
  VisitorPass,
  WorkPermit,
  WorkPermitInput,
  VisitorPassInput,
  Vehicle,
  WallAuthor,
  WallPost,
  WallTag,
  ParkingRules,
} from "@/types/content";
import type { CommitteeForm, ToggleKey } from "@/types/site";
import type {
  Announcement,
  AnnouncementEdit,
  AnnouncementInput,
  AnnouncementReadCount,
  AnnouncementReader,
  AnnouncementTemplate,
  AnnouncementTemplateInput,
  LogbookEntry,
  LogbookInput,
  LogbookPhrase,
  CloudUsage,
  Concierge,
  ConciergeInput,
  ConciergeKind,
  ConciergeOnDuty,
  ConciergePasskeyPurpose,
  ConciergePasskeyRequestStatus,
  ConciergeRosterEntry,
  ConciergeSettings,
  ConciergeShift,
  ConciergeShiftHistory,
  ExpectedParcel,
  ExpectedParcelInput,
  Parcel,
  ParcelAuthorization,
  ParcelCloseReason,
  ParcelInput,
  ParcelRecipient,
  ParcelStatus,
  RetentionSettings,
  WorkInsurance,
} from "@/types/content";
import type { BoothTerm } from "@/lib/booth-terms";

/**
 * Quien escribe en el muro, según la sesión. Con Supabase la base vuelve a tomar el autor de la
 * sesión (no se puede suplantar) y solo usa `unitId` si la vivienda es suya.
 */
export type WallWriter = { author: WallAuthor; unitId?: string };

export type WallPostQuery = { tagId?: string; offset: number; limit: number; viewerId: string };

/** Foto ya comprimida y validada, lista para guardar (muro, mantención). */
export type NewPhoto = UploadedPhoto & { sortOrder: number };
export type NewWallPhoto = NewPhoto;

/** Encomiendas, de la recibida más reciente a la más antigua. `viewer`: quien pide (con Supabase decide RLS). */
export type ParcelQuery = {
  viewer: ParcelViewer;
  /** Solo las suyas, aunque pueda ver todas (el super administrador que vive en el condominio). */
  own?: boolean;
  status?: ParcelStatus;
  /** Recibidas desde (incluido) y hasta (excluido) estos momentos. */
  from?: Date;
  to?: Date;
};

/** Ingresos de visitas, del más reciente al más antiguo. */
export type VisitorEntryQuery = {
  unitId?: string;
  /** Solo los que entraron desde este momento. */
  from?: Date;
  /** Solo los que entraron antes de este momento. */
  to?: Date;
  /** Como máximo esta cantidad (los más recientes). */
  limit?: number;
  /** Solo quienes siguen dentro (sin salida registrada). */
  open?: boolean;
};

/** Resultado de un cambio en la mantención de vecinos: el mensaje se muestra tal cual. */
export type ChangeResult = { ok: true } | { ok: false; message: string };

/** Mensajes para un dato que ya existe (únicos por condominio): los mismos en memoria y con Supabase. */
export const duplicateMessages = {
  email: "Ya hay una persona con ese correo.",
  rut: "Ya hay una persona con ese RUT.",
  foreign_id: "Ya hay una persona con ese pasaporte o documento.",
  plate: "Esa patente ya está registrada en una vivienda.",
  membership: "La persona ya está en esa vivienda.",
  frequentVisitor: "Esa persona ya está en las visitas frecuentes de la vivienda.",
  visitorPass: "Esa persona ya está autorizada para ese día.",
  concierge: "Ya hay un conserje con ese RUT.",
  announcementTemplate: "Ya hay un aviso rápido con ese título.",
  logbookPhrase: "Ya hay una frase rápida con ese texto.",
} as const;

/** Página de la auditoría, del cambio más reciente al más antiguo. */
export type AuditQuery = { actions: AuditAction[]; tables?: string[]; page: number; perPage: number };

/** Quién mira mantención: decide qué solicitudes ve (en el modo demo; con Supabase, RLS). */
export type MaintenanceViewer = { id: string; unitIds: string[]; manager: boolean };

/** Página del listado de mantención: urgentes primero y luego las más recientes. */
export type MaintenanceQuery = {
  viewer: MaintenanceViewer;
  statuses: MaintenanceStatus[];
  scope?: MaintenanceScope;
  page: number;
  perPage: number;
};

/** Vehículos y mascotas de la casa que salen con alguien (ver `householdLeaving()`). */
export type Belongings = { vehicleIds: string[]; petIds: string[] };

export type PersonMove = Belongings & { fromUnitId: string; toUnitId: string; relation?: UnitRelation };

/** Visitas frecuentes de una vivienda (o de todas, para el personal), en los estados pedidos. */
export type FrequentVisitorQuery = { unitId?: string; statuses: FrequentVisitorStatus[] };

/** Quién maneja un permiso por obra (modo demo; la base lo sabe por la sesión). */
export type WorkPermitActor = { personId: string; isHolder: boolean; isAdministration: boolean };

/** Autorizaciones previas: de una vivienda o de todas (el personal), por id o por día ("AAAA-MM-DD"). */
export type VisitorPassQuery = { id?: string; unitId?: string; from?: string; to?: string };

/** Quién toca el libro: la administración (lo suyo queda aprobado) o una persona de la vivienda (pendiente). */
export type FrequentVisitorActor = { personId: string; admin: boolean };

export type ReserveResult = { ok: true; reservations: ParkingReservation[] } | { ok: false; error: ReservationError };

/** Viviendas, personas, sus vínculos y sus patentes. */
export type PeopleStore = {
  getUnits(): Promise<Unit[]>;
  getUnit(id: string): Promise<Unit | undefined>;
  /** Marca una vivienda como exterior (da a la calle) o interior: solo la administración. */
  setUnitExterior(unitId: string, exterior: boolean): Promise<ChangeResult>;
  /**
   * Marca la vivienda como arrendada (salen los vehículos, las mascotas y las visitas del dueño) o deja de estarlo, si
   * no vive un arrendatario. La llegada del primer arrendatario también la marca.
   */
  setUnitRented(unitId: string, rented: boolean): Promise<ChangeResult>;
  getResidents(): Promise<Resident[]>;
  // * Mantención de vecinos (administración y super administrador; con Supabase, RLS y el trigger guard_people_changes).
  /** Todas las personas del condominio (activas y dadas de baja) con sus viviendas. */
  getPeople(): Promise<Person[]>;
  /** Con `unitId`, solo las de esa vivienda. */
  getVehicles(options?: { unitId?: string }): Promise<Vehicle[]>;
  /**
   * Quiénes viven en cada vivienda, solo con su nombre corto (para el comité, que no lee people). Con
   * Supabase, vacío si el perfil no puede manejar patentes de otras viviendas.
   */
  getUnitShortNames(): Promise<{ unitId: string; name: string }[]>;
  /** Crea una persona y la deja en una vivienda; sin `membership`, una cuenta de personal (no vive en el condominio). */
  createPerson(input: PersonInput, membership?: Membership): Promise<ChangeResult & { id?: string }>;
  /**
   * Último ingreso a la app de cada persona que ya entró (id → fecha ISO). Con Supabase, vacío salvo para
   * el super administrador (`people_last_sign_in()`).
   */
  getLastSignIns(): Promise<Record<string, string>>;
  updatePerson(personId: string, input: PersonInput): Promise<ChangeResult>;
  /** Celular de la persona de la sesión (Mi Perfil). */
  getOwnPhone(personId: string): Promise<string | undefined>;
  /** La persona de la sesión cambia su celular (ya normalizado, "9 1234 5678"); el resto lo cambia la administración. */
  updateOwnPhone(personId: string, phone: string): Promise<ChangeResult>;
  /** Cómo sale en el directorio la persona de la sesión: su celular y la forma de su cargo (solo si es del comité). */
  getOwnDirectorySettings(personId: string): Promise<OwnDirectorySettings>;
  setOwnDirectoryPhone(personId: string, visible: boolean): Promise<ChangeResult>;
  /** La forma de su cargo (masculino o femenino; `null`, el nombre neutro). Validarla antes con `parseCommitteeForm()`. */
  setOwnCommitteeForm(personId: string, form: CommitteeForm | null): Promise<ChangeResult>;
  /** Dar de baja (no ingresa; se conserva su historial) o reactivar. */
  setPersonActive(personId: string, active: boolean): Promise<ChangeResult>;
  /** Ids de las personas bloqueadas: solo los ve el super administrador (al resto, vacío). */
  getBlockedPeople(): Promise<string[]>;
  /** ¿Está bloqueada la persona de la sesión? Con Supabase lo responde la base para la sesión; el id es del modo demo. */
  isBlocked(personId: string): Promise<boolean>;
  /** Bloquea o desbloquea a un vecino (solo el super administrador; la base lo exige). */
  setPersonBlocked(personId: string, blocked: boolean): Promise<ChangeResult>;
  /** Agrega a la persona a una vivienda o cambia su relación con ella. */
  setMembership(personId: string, membership: Membership): Promise<ChangeResult>;
  /** Sale de esa vivienda, con los vehículos y las mascotas indicados, y sigue en la app. */
  removeMembership(personId: string, unitId: string, belongings: Belongings): Promise<ChangeResult>;
  /** Se fue del condominio: lo da de baja, y salen de esa vivienda los vehículos y las mascotas indicados. */
  retirePerson(personId: string, unitId: string, belongings: Belongings): Promise<ChangeResult>;
  /** Mudanza: lleva a la persona y todo lo vigente a otra vivienda (ver `move_belongings()`) y, si se indica, cambia su relación. */
  movePerson(personId: string, move: PersonMove): Promise<ChangeResult>;
  addVehicle(unitId: string, plate: string): Promise<ChangeResult>;
  getAdministrationEmails(): Promise<string[]>;
  /**
   * Correo de las cuentas de conserjería (el buzón compartido de la caseta) para los cambios de Mi Perfil.
   * Con Supabase, vacío si "Avisar a conserjería los cambios de contacto" está apagada.
   */
  getContactChangeConciergeEmails(): Promise<string[]>;
  /** Personas activas de una vivienda con su documento. Con Supabase, solo si quien pide vive en ella. */
  getHousehold(unitId: string): Promise<HouseholdMember[]>;
  deleteVehicle(vehicleId: string): Promise<ChangeResult>;
  /** Quién inició sesión. null si nadie (o si su correo ya no está habilitado). */
  getCurrentMember(): Promise<Member | null>;
};

/** Módulos encendidos, ingreso seguro, auditoría y espacio en la nube. */
export type SettingsStore = {
  /** Si la pantalla de ingreso (sin sesión) ofrece entrar con passkey. */
  getLoginPasskeyEnabled(): Promise<boolean>;
  /**
   * Personas con app de códigos o passkey que quien pide puede restablecer (id → qué tiene): la
   * administración, los vecinos; el super administrador, todos.
   */
  getSecureLogins(): Promise<Record<string, SecureLogin>>;
  /** Cuántas personas usan cada opción de ingreso, para advertir antes de apagarla. Solo el super administrador; al resto, ceros. */
  getSecureLoginUsage(): Promise<SecureLoginUsage>;
  /** Borra la app de códigos y las passkeys de la persona (perdió el celular); vuelve a entrar con el correo. */
  resetSecureLogin(personId: string): Promise<ChangeResult>;
  /** Auditoría (solo el super administrador; con Supabase, RLS). En modo demo no hay: devuelve vacío. */
  getAuditLog(query: AuditQuery): Promise<{ entries: AuditEntry[]; total: number }>;
  /** Espacio usado en la nube; null si quien pide no es el super administrador. */
  getCloudUsage(): Promise<CloudUsage | null>;
  /** Apagados (lo contratado parte encendido) y encendidos (las secciones que parten apagadas). */
  getToggleState(): Promise<ToggleState>;
  setToggleEnabled(key: ToggleKey, enabled: boolean): Promise<void>;
  /** Contrata un módulo (queda apagado hasta que la administración lo encienda) o lo quita (se apaga). */
  setPlanToggle(key: PlanKey, included: boolean): Promise<void>;
};

/** Solicitudes de mantención. */
export type MaintenanceStore = {
  // * Mantención (con Supabase, RLS: comunes para todos; de vivienda, para esa vivienda y la gestión).
  getMaintenanceRequests(query: MaintenanceQuery): Promise<{ requests: MaintenanceRequest[]; total: number }>;
  /** Con su historial y fotos; proveedor y costo solo si `viewer.manager`. null si no existe o no la puede ver. */
  getMaintenanceRequest(id: string, viewer: MaintenanceViewer): Promise<MaintenanceRequest | null>;
  /** Devuelve el id. Quien reporta lo pone la base desde la sesión (en el modo demo, `reporter`). */
  createMaintenanceRequest(input: MaintenanceInput, reporter: { id: string; name: string }): Promise<string>;
  /** `kind`: del problema (quien reporta) o del trabajo hecho (la gestión, al resolver). */
  addMaintenancePhoto(requestId: string, photo: NewPhoto, kind?: MaintenancePhotoKind): Promise<void>;
  /** "A mí también me pasa": apoya o quita el apoyo a una común pendiente. */
  setMaintenanceSupport(requestId: string, personId: string, supported: boolean): Promise<ChangeResult>;
  /** Pregunta o respuesta (quien reportó, su vivienda o la gestión). El nombre solo se guarda si es de la gestión. */
  addMaintenanceComment(
    requestId: string,
    body: string,
    author: { id: string; name: string; manager: boolean },
  ): Promise<ChangeResult>;
  /** Quien reportó corrige o retira la suya mientras siga abierta. */
  editOwnMaintenance(
    requestId: string,
    personId: string,
    input: Pick<MaintenanceInput, "title" | "description" | "category" | "priority">,
  ): Promise<ChangeResult>;
  withdrawOwnMaintenance(requestId: string, personId: string): Promise<ChangeResult>;
  /** ¿Quedó resuelto? Quien reportó confirma o reabre; la gestión la cierra definitivamente. */
  confirmMaintenance(
    requestId: string,
    answer: { ok: boolean; note?: string },
    actor: { id: string; name: string; manager: boolean },
  ): Promise<ChangeResult>;
  /** Correo de quien reportó (solo la gestión) y de las cuentas de administración (urgentes, certificados). */
  getMaintenanceReporterEmail(requestId: string): Promise<string | null>;
  getMaintenancePhoto(photoId: string, thumb?: boolean): Promise<{ bytes: Uint8Array; type: string } | null>;
  /** Estado, nota en el historial, responsable y, al resolver, proveedor y costo (solo la gestión). */
  changeMaintenanceStatus(id: string, change: MaintenanceStatusChange, author: { name: string }): Promise<ChangeResult>;
  /** Corrige categoría, prioridad o tipo (solo la gestión). */
  updateMaintenanceDetails(
    id: string,
    details: Pick<MaintenanceInput, "category" | "priority" | "scope" | "unitId">,
  ): Promise<ChangeResult>;
};

/** Reservas de estacionamientos y permisos por obra. */
export type ParkingStore = {
  getParkingReservations(options: { from: Date; unitId?: string }): Promise<ParkingReservation[]>;
  /** Reglas de reserva de la comunidad (en la base, community_settings; en demo, demo.ts). */
  getParkingRules(): Promise<ParkingRules>;
  getBusySlots(from: Date): Promise<BusySlot[]>;
  /** Todos los estacionamientos pedidos o ninguno. */
  reserveParkingSpots(request: ReservationsRequest & { residentId: string }, now: Date): Promise<ReserveResult>;
  cancelParkingReservation(id: string, unitId: string, now: Date): Promise<boolean>;
  /** Personal: cancela (futura) o libera (en curso) la reserva de cualquier vivienda. Devuelve cómo era, o null. */
  staffCancelParkingReservation(id: string, now: Date): Promise<ParkingReservation | null>;
  /** Permisos por obra, también los terminados. Con Supabase, RLS: los de la propia vivienda o, el personal, todos. */
  getWorkPermits(query: { unitId?: string }): Promise<WorkPermit[]>;
  /** "taken" se responde como un mensaje: otro reservó el estacionamiento entretanto. La base revisa los máximos. */
  createWorkPermit(input: WorkPermitInput, actor: WorkPermitActor, now: Date): Promise<ChangeResult>;
  /** Sin motivo, lo termina un titular; con motivo, lo anula la administración. */
  closeWorkPermit(id: string, reason: string | undefined, actor: WorkPermitActor, now: Date): Promise<ChangeResult>;
  /** Solo la administración. `until`: "AAAA-MM-DD". */
  extendWorkPermit(id: string, until: string, actor: WorkPermitActor, now: Date): Promise<ChangeResult>;
};

/** Registro de visitas, acceso previo y visitas frecuentes. */
export type VisitorsStore = {
  getVisitorEntries(options: VisitorEntryQuery): Promise<VisitorEntry[]>;
  /** Visitas de una vivienda para quien vive ahí: sin RUT, documento, teléfono ni notas; 30 días y desde que llegó. */
  getUnitVisitorEntries(unitId: string, from: Date): Promise<VisitorEntry[]>;
  registerVisitorEntry(
    input: VisitorEntryInput & { reservationId?: string; frequentVisitorId?: string; visitorPassId?: string },
    now: Date,
  ): Promise<VisitorEntry>;
  /**
   * * Visitas frecuentes. Con Supabase, RLS decide qué ve cada uno (la vivienda las suyas, conserjería las
   * * aprobadas) y las funciones de la base exigen quién pide (propietario, cónyuge o arrendatario) y el límite.
   */
  getFrequentVisitors(query: FrequentVisitorQuery): Promise<FrequentVisitor[]>;
  /** Pendiente si la pide la vivienda; aprobada si la carga la administración. */
  requestFrequentVisitor(
    input: FrequentVisitorInput,
    actor: FrequentVisitorActor,
  ): Promise<ChangeResult & { id?: string }>;
  addFrequentVisitorPlate(id: string, plate: string, actor: FrequentVisitorActor): Promise<ChangeResult>;
  /** Quitar acceso es inmediato: la patente se borra. */
  removeFrequentVisitorPlate(plateId: string): Promise<ChangeResult>;
  removeFrequentVisitor(id: string, actor: FrequentVisitorActor): Promise<ChangeResult>;
  /** Visto bueno de la administración: aprueba o rechaza la visita pendiente o sus patentes nuevas. */
  reviewFrequentVisitor(
    id: string,
    approve: boolean,
    note: string | undefined,
    actor: FrequentVisitorActor,
  ): Promise<ChangeResult>;
  /** Acceso previo, también las usadas y las anuladas. Con Supabase, RLS: los titulares y el personal. */
  getVisitorPasses(query: VisitorPassQuery): Promise<VisitorPass[]>;
  /** `today`: "AAAA-MM-DD" (la base usa el suyo). El QR se arma con el id. */
  createVisitorPass(input: VisitorPassInput, personId: string, today: string): Promise<ChangeResult & { id?: string }>;
  cancelVisitorPass(id: string): Promise<ChangeResult>;
  /** Cupos de visitas frecuentes por vivienda (lo ajusta la administración). */
  getFrequentVisitorLimit(): Promise<number>;
  setFrequentVisitorLimit(limit: number): Promise<ChangeResult>;
  /** Último ingreso con esa patente o ese RUT (visitas frecuentes), o null. */
  findLastVisitor(query: { plate?: string; rut?: string; foreignId?: string }): Promise<VisitorEntry | null>;
  /**
   * Personal: ocupación de una visita sin reserva (reserva de la vivienda a nombre de quien la
   * registra). "taken" si el estacionamiento se ocupó entretanto.
   */
  createVisitorOccupancy(input: {
    unitId: string;
    spotId: string;
    personId: string;
    startsAt: Date;
    endsAt: Date;
    /** false para un servicio: no cuenta para el límite de reservas de la vivienda. */
    countsTowardLimit: boolean;
  }): Promise<{ ok: true; reservationId: string } | { ok: false; reason: "taken" }>;
  /** null si la visita no existe o ya salió; `released`: si liberó la reserva en curso que ocupaba. */
  registerVisitorExit(id: string, now: Date): Promise<{ released: boolean } | null>;
  /**
   * Personal: la reserva que ocupa una visita que sigue dentro termina en `until`; la nota se agrega a
   * las de la visita. "taken" si choca con otra reserva; "not-found" si ya salió o no ocupa una.
   */
  extendVisitorStay(
    id: string,
    until: Date,
    note: string | undefined,
    now: Date,
  ): Promise<"ok" | "taken" | "not-found">;
};

/** Plazos de conservación y aviso de privacidad. */
export type PrivacyStore = {
  /** Plazos de conservación de los datos personales (los ajusta la administración). */
  getRetentionSettings(): Promise<RetentionSettings>;
  setRetentionSettings(settings: RetentionSettings): Promise<ChangeResult>;
  /**
   * * Aviso de privacidad: lo que muestra la página pública, también sin sesión (el responsable y los plazos). El
   * * responsable lo cambian la administración y el super administrador.
   */
  getPublicPrivacyNotice(): Promise<PublicPrivacyNotice>;
  setPrivacyContact(contact: PrivacyContact): Promise<ChangeResult>;
  /** Versión del aviso que leyó la persona (null si nunca lo leyó). */
  getPrivacyNoticeRead(personId: string): Promise<string | null>;
  /** Deja constancia de que la persona de la sesión leyó esta versión. */
  readPrivacyNotice(personId: string, version: string): Promise<ChangeResult>;
  /** Lo mismo, por el conserje con el turno abierto en este equipo (la cuenta de la caseta es compartida). */
  readConciergePrivacyNotice(version: string): Promise<ChangeResult>;
  /** Cuántas personas leyeron esta versión, de las que deben leerla (solo la gestión). */
  getPrivacyReadSummary(version: string): Promise<PrivacyReadSummary>;
};

/** Certificado de residencia. */
export type CertificatesStore = {
  /**
   * * Certificado de residencia en PDF: los datos del emisor y la firma (solo la administración los lee y cambia),
   * * emitir uno para personas de la propia vivienda y verificarlo por su código, también sin sesión.
   */
  getCertificateIssuer(): Promise<CertificateIssuer | null>;
  setCertificateIssuer(issuer: CertificateIssuer): Promise<ChangeResult>;
  getCertificateSignature(): Promise<CertificateImage | null>;
  /** Null quita la firma. */
  setCertificateSignature(signature: CertificateImage | null): Promise<ChangeResult>;
  /** El logo de la administración, opcional: sin él el PDF se emite igual. */
  getCertificateLogo(): Promise<CertificateImage | null>;
  /** Null quita el logo. */
  setCertificateLogo(logo: CertificateImage | null): Promise<ChangeResult>;
  /** Toma el folio, lo registra y avisa a la administración; entrega todo lo que lleva el PDF. */
  issueResidenceCertificate(input: {
    unitId: string;
    personIds: string[];
    purpose?: string;
    requesterId: string;
  }): Promise<{ ok: true; document: CertificateDocument } | { ok: false; message: string }>;
  verifyResidenceCertificate(code: string): Promise<CertificateVerification | null>;
  /** Los certificados vigentes de la vivienda, de cualquiera de sus personas (`unit_residence_certificates()`). */
  getUnitCertificates(unitId: string): Promise<UnitCertificate[]>;
  /**
   * El mismo PDF de un certificado vigente de la vivienda de `personId`, para descargarlo otra vez: sin folio
   * nuevo ni aviso a la administración (`residence_certificate_document()`).
   */
  getCertificateDocument(
    certificateId: string,
    personId: string,
  ): Promise<{ ok: true; document: CertificateDocument } | { ok: false; message: string }>;
  /** Los últimos emitidos, del más nuevo al más antiguo (solo la administración). */
  getIssuedCertificates(limit: number): Promise<IssuedCertificate[]>;
};

/** Indicadores y favoritos. */
export type IndicatorsStore = {
  /**
   * * Indicadores de los últimos meses que el perfil puede ver (la base filtra con can_view_indicator(); el modo
   * * demo, con canViewIndicator()). El detalle por vivienda llega solo a la administración.
   */
  getIndicators(actor: Actor & { blocked?: boolean }, now: Date): Promise<Omit<IndicatorData, "mine">>;
  /**
   * * "Tu vivienda": lo de quien mira en el mes en curso y en el anterior (indicator_mine() en la base, que toma a la
   * * persona de la sesión). Nunca lo de otra persona.
   */
  getMyIndicators(viewer: IndicatorViewer, now: Date): Promise<IndicatorMineRow[]>;
  /** Claves de los indicadores favoritos de la persona, en el orden en que los marcó. */
  getIndicatorFavorites(personId: string): Promise<string[]>;
  /** Marca o desmarca un favorito; rechaza el quinto (set_indicator_favorite() en la base). */
  setIndicatorFavorite(personId: string, key: string, favorite: boolean): Promise<ChangeResult>;
};

/** Muro y próximo evento. */
export type WallStore = {
  getWallTags(): Promise<WallTag[]>;
  createWallTag(name: string): Promise<void>;
  updateWallTag(id: string, changes: { name?: string; active?: boolean }): Promise<void>;
  /** Elimina la etiqueta: sus publicaciones quedan sin etiqueta. */
  deleteWallTag(id: string): Promise<void>;
  /** Cuántas publicaciones usan cada etiqueta (id → cantidad). */
  getWallTagUsage(): Promise<Record<string, number>>;
  /**
   * Una página de publicaciones publicadas, de la más nueva a la más antigua, y el total (para el
   * paginador). `viewerId`: para saber cuáles le gustan.
   */
  getWallPosts(options: WallPostQuery): Promise<{ posts: WallPost[]; total: number }>;
  /** Una publicación publicada, o null si no existe. */
  getWallPost(postId: string, viewerId: string): Promise<WallPost | null>;
  /** Crea la publicación en borrador (mientras se suben las fotos) y devuelve su id. */
  /** `notify`: avisar a todos al publicar, salvo "No avisar a todos" (la base crea las notificaciones al publicarla). */
  createWallPost(input: PostInput, writer: WallWriter, notify?: boolean): Promise<string>;
  addWallPhoto(postId: string, photo: NewWallPhoto): Promise<void>;
  publishWallPost(postId: string): Promise<void>;
  /** Cambia título, texto y etiqueta (las fotos no). Con Supabase, solo su autor (RLS). */
  updateWallPost(postId: string, input: PostInput): Promise<void>;
  /** Autor de una publicación (también en borrador, para su autor). null si no existe o no la puede ver. */
  getWallPostAuthorId(postId: string): Promise<string | null>;
  getWallCommentAuthorId(commentId: string): Promise<string | null>;
  /** Borra la publicación con sus fotos, me gusta y comentarios. */
  deleteWallPost(postId: string): Promise<void>;
  getWallPhoto(photoId: string, thumb?: boolean): Promise<{ bytes: Uint8Array; type: string } | null>;
  /** Quita fotos de una publicación (registro y archivo). Con Supabase, su autor o la moderación (RLS). */
  deleteWallPhotos(photoIds: string[]): Promise<void>;
  /** Deja las fotos en el orden de `photoIds` (todas las de la publicación). */
  reorderWallPhotos(postId: string, photoIds: string[]): Promise<void>;
  setWallLike(postId: string, personId: string, liked: boolean): Promise<void>;
  addWallComment(postId: string, body: string, writer: WallWriter): Promise<void>;
  deleteWallComment(commentId: string): Promise<void>;
  getUpcomingEvents(): Promise<UpcomingEvent[]>;
  createUpcomingEvent(input: UpcomingEventInput): Promise<void>;
  deleteUpcomingEvent(id: string): Promise<void>;
  /** Si recibe los avisos del muro (lo elige en Mi Perfil). */
  getWallNotifications(personId: string): Promise<boolean>;
  setWallNotifications(personId: string, enabled: boolean): Promise<ChangeResult>;
};

/** Directorio de la comunidad y comité. */
export type DirectoryStore = {
  /** Directorio de la comunidad (contactos, cuenta para pagos, documentos e información útil). */
  getCommunityDirectory(): Promise<CommunityDirectory>;
  /** Integrantes del comité para el directorio (salen de Vecinos; sin los bloqueados). */
  getCommitteeMembers(): Promise<CommitteeMember[]>;
  /**
   * Directorio completo (administración y super administrador; con Supabase, RLS lo exige). Un `id`
   * null crea; si no, edita.
   */
  saveDirectoryGroup(id: string | null, input: ContactGroupInput): Promise<ChangeResult>;
  deleteDirectoryGroup(id: string): Promise<ChangeResult>;
  saveDirectoryContact(groupId: string, id: string | null, input: ContactInput): Promise<ChangeResult>;
  deleteDirectoryContact(id: string): Promise<ChangeResult>;
  saveDirectoryLink(id: string | null, input: CommunityLinkInput): Promise<ChangeResult>;
  deleteDirectoryLink(id: string): Promise<ChangeResult>;
  saveDirectoryNote(id: string | null, input: CommunityNoteInput): Promise<ChangeResult>;
  deleteDirectoryNote(id: string): Promise<ChangeResult>;
  saveBankAccount(input: BankAccount): Promise<ChangeResult>;
  /**
   * Cambios simples: también el comité con "El comité edita el directorio" (con Supabase, funciones de
   * la base que revisan el perfil y la sección).
   */
  updateDirectoryGroupPhone(id: string, phone: string | undefined): Promise<ChangeResult>;
  updateDirectoryContactBasics(id: string, input: ContactBasicsInput): Promise<ChangeResult>;
  moveDirectoryContact(id: string, offset: -1 | 1): Promise<ChangeResult>;
  updateDirectoryNoteText(id: string, text: string): Promise<ChangeResult>;
  /** Modo demo: si a esa persona le valen los permisos del comité. Con Supabase lo trae `getCurrentMember()`. */
  isCommitteeResponsible(personId: string): Promise<boolean>;
  setCommitteeResponsible(personId: string, responsible: boolean): Promise<ChangeResult>;
  /** Cargo de un integrante del comité (ya validado contra la config) o `null` para quitarlo. */
  setCommitteePosition(personId: string, position: string | null): Promise<ChangeResult>;
  /**
   * Correo del grupo del comité en el directorio (null lo borra). Lo cambian el comité, la administración
   * y el super administrador; con Supabase, set_committee_email() exige el perfil.
   */
  setCommitteeEmail(email: string | null): Promise<ChangeResult>;
};

/** La campana y los avisos al celular. */
export type NotificationsStore = {
  /**
   * Notificaciones de la campana de esa persona, de la más nueva a la más antigua. Con Supabase, RLS ya
   * entrega solo las de la sesión: `personId` lo usa el modo demo.
   */
  getNotifications(personId: string): Promise<AppNotification[]>;
  /** La marca como leída y la devuelve (para llevar a lo que avisa); null si no es suya o no existe. */
  markNotificationRead(id: string, personId: string): Promise<AppNotification | null>;
  /** Devuelve cuántas marcó. */
  markAllNotificationsRead(personId: string): Promise<number>;
  /**
   * Avisos al celular: guarda este dispositivo para la persona de la sesión y devuelve su id. En el modo demo no
   * hay avisos: la app no los ofrece.
   */
  savePushDevice(device: PushDevice): Promise<string>;
  /** Si el dispositivo sigue activo para la persona de la sesión. */
  hasPushDevice(id: string): Promise<boolean>;
  deletePushDevice(id: string): Promise<void>;
};

/** Avisos y avisos rápidos. */
export type AnnouncementsStore = {
  /**
   * * Avisos de la conserjería y la administración. Con Supabase, RLS decide cuáles ve cada persona y las funciones
   * * quién los escribe; en el modo demo, `viewer` y las Server Actions.
   */
  /** Los publicados que ve `viewer`, del más nuevo al más antiguo (como máximo 200). */
  getAnnouncements(viewer: AnnouncementViewer): Promise<Announcement[]>;
  /** Un aviso publicado, o null si no existe o no le llega. */
  getAnnouncement(id: string, viewer: AnnouncementViewer): Promise<Announcement | null>;
  /** Quién lo escribió, también si es un borrador; null si no existe. */
  getAnnouncementAuthorId(id: string): Promise<string | null>;
  /** Crea un borrador: lo ve solo su autor hasta `publishAnnouncement()`. */
  createAnnouncement(
    input: AnnouncementInput,
    author: Pick<Resident, "id" | "role">,
  ): Promise<ChangeResult & { id?: string }>;
  addAnnouncementPhoto(id: string, photo: NewPhoto): Promise<ChangeResult>;
  setAnnouncementDocument(id: string, document: { name: string; bytes: Uint8Array }): Promise<ChangeResult>;
  /** Lo publica y avisa en la campana (y al celular, con `push`) a quienes les llega. */
  publishAnnouncement(id: string): Promise<ChangeResult>;
  updateAnnouncement(id: string, input: AnnouncementEdit): Promise<ChangeResult>;
  /** Ya terminó o ya apareció; con `false`, vuelve a estar vigente. */
  resolveAnnouncement(id: string, resolved: boolean): Promise<ChangeResult>;
  /** Borra el aviso (o el borrador) con sus archivos y sus notificaciones. */
  deleteAnnouncement(id: string): Promise<ChangeResult>;
  getAnnouncementPhoto(photoId: string, thumb?: boolean): Promise<{ bytes: Uint8Array; type: string } | null>;
  getAnnouncementDocument(id: string): Promise<{ bytes: Uint8Array; name: string } | null>;
  /** Queda como leído por la persona, también en la campana. */
  markAnnouncementRead(id: string, personId: string): Promise<void>;
  /** Viviendas que lo leyeron, por aviso (solo quien publica). */
  getAnnouncementReadCounts(ids: string[]): Promise<Record<string, AnnouncementReadCount>>;
  /** Quiénes lo leyeron (solo el super administrador). */
  getAnnouncementReaders(id: string): Promise<AnnouncementReader[]>;
  /** Avisos rápidos, por título (los lee quien publica; RLS). */
  getAnnouncementTemplates(): Promise<AnnouncementTemplate[]>;
  /** Crea uno o, con `id`, lo corrige. El título no se repite en el condominio. */
  saveAnnouncementTemplate(input: AnnouncementTemplateInput, id?: string): Promise<ChangeResult>;
  deleteAnnouncementTemplate(id: string): Promise<ChangeResult>;
};

/** Libro de novedades. */
export type LogbookStore = {
  /**
   * * Libro de novedades de la caseta. Con Supabase, RLS decide quién lo lee y las funciones quién escribe, corrige o
   * * responde; en el modo demo, las Server Actions, y cada método repite lo que hace la base (versiones y avisos).
   */
  /** Los registros que pasaron entre `from` y `to` (ISO UTC), del más reciente al más antiguo. */
  getLogbookEntries(range: { from: string; to: string }): Promise<LogbookEntry[]>;
  /** Los reclamos abiertos, de cualquier día: esperan respuesta. */
  getOpenLogbookComplaints(): Promise<LogbookEntry[]>;
  getLogbookEntry(id: string): Promise<LogbookEntry | null>;
  /** Anota y, si es un reclamo, avisa en la campana a quienes lo responden. */
  addLogbookEntry(input: LogbookInput, author: Pick<Resident, "id" | "role">): Promise<ChangeResult & { id?: string }>;
  addLogbookPhoto(id: string, photo: NewPhoto): Promise<ChangeResult>;
  /** Lo que decía queda como una versión anterior. */
  correctLogbookEntry(id: string, input: LogbookCorrection): Promise<ChangeResult>;
  /** Responde y, con `close`, lo cierra (y se va el aviso de la campana); sin cerrar, queda o vuelve a abierto. */
  answerLogbookComplaint(
    id: string,
    answer: { response: string; close: boolean },
    responder: Pick<Resident, "id" | "role">,
  ): Promise<ChangeResult>;
  getLogbookPhoto(photoId: string, thumb?: boolean): Promise<{ bytes: Uint8Array; type: string } | null>;
  /** Frases rápidas, en orden alfabético. */
  getLogbookPhrases(): Promise<LogbookPhrase[]>;
  /** Crea una o, con `id`, la corrige. No se repiten en el condominio. */
  saveLogbookPhrase(phrase: { text: string; notes: string }, id?: string): Promise<ChangeResult>;
  deleteLogbookPhrase(id: string): Promise<ChangeResult>;
};

/** Censo de mascotas. */
export type PetsStore = {
  /**
   * * Censo de mascotas. Con Supabase, RLS decide qué ve cada uno: la vivienda las suyas, el personal todas y el
   * * resto del condominio solo las perdidas. En el modo demo, las páginas filtran con `canViewPet()`.
   */
  /** Mascotas activas de una vivienda o, sin `unitId`, de todas las que puede ver quien pide. */
  getPets(query: { unitId?: string }): Promise<Pet[]>;
  /** Una mascota (también dada de baja), o null si no existe o no la puede ver. */
  getPet(id: string): Promise<Pet | null>;
  /** Las que siguen perdidas (las ve todo el condominio). */
  getLostPets(): Promise<Pet[]>;
  /**
   * `managedBy`: quien la registra en una casa que no es la suya (la administración): su baja pide autorización y se
   * les avisa a los titulares. Solo en el modo demo; con Supabase lo decide la base.
   */
  createPet(unitId: string, input: PetInput, managedBy?: string): Promise<ChangeResult & { id?: string }>;
  updatePet(id: string, input: PetInput): Promise<ChangeResult>;
  addPetPhoto(petId: string, photo: NewPhoto): Promise<ChangeResult>;
  /** Quita la foto (registro y archivo). */
  deletePetPhoto(petId: string, photoId: string): Promise<ChangeResult>;
  getPetPhoto(photoId: string, thumb?: boolean): Promise<{ bytes: Uint8Array; type: string } | null>;
  /** Dar de baja (murió o se fue) o reactivar. */
  setPetActive(id: string, active: boolean): Promise<ChangeResult>;
  /**
   * Perdida: la base copia el contacto de quien la reporta si vive ahí (en el modo demo, `reporter`) y avisa a
   * todo el condominio.
   */
  reportLostPet(
    id: string,
    note: string | undefined,
    reporter: { name: string; phone?: string; livesThere: boolean },
  ): Promise<ChangeResult>;
  markPetFound(id: string): Promise<ChangeResult>;
  /**
   * Avisos a la casa de una mascota, del más nuevo al más antiguo. Con Supabase, RLS: la casa y el personal ven los
   * abiertos y la administración, también los cerrados; en el modo demo filtran las páginas.
   */
  getPetNotices(query: { petId?: string; open?: boolean }): Promise<PetNotice[]>;
  /** Avisa a todos los que viven en la casa y reemplaza al aviso abierto. `senderId`: solo en el modo demo. */
  sendPetNotice(petId: string, input: PetNoticeInput, senderId: string): Promise<ChangeResult>;
  /** Responde alguien de la casa. Le llega a quien envió el aviso. `person`: solo en el modo demo. */
  answerPetNotice(id: string, answer: PetNoticeAnswer, person: { id: string; name: string }): Promise<ChangeResult>;
  /** Lo cierra el personal (ej: la entregó). */
  closePetNotice(id: string): Promise<ChangeResult>;
  /** Solicitudes de baja, de la más nueva a la más antigua. Con Supabase, RLS: los titulares y la administración. */
  getPetRemovals(query: { petId?: string; open?: boolean }): Promise<PetRemoval[]>;
  /** Un titular pide la baja. `person`: solo en el modo demo. */
  requestPetRemoval(petId: string, input: PetRemovalInput, person: { id: string; name: string }): Promise<ChangeResult>;
  /** La administración la autoriza (sale del censo) o no, con el porqué. `actorId`: solo en el modo demo. */
  reviewPetRemoval(id: string, approve: boolean, reply: string | undefined, actorId: string): Promise<ChangeResult>;
  /** Exige o deja de exigir la autorización. `actorId`: solo en el modo demo. */
  setPetManaged(petId: string, managed: boolean, actorId: string): Promise<ChangeResult>;
  /** Avisos de los vecinos que esperan revisión, del más nuevo al más antiguo. Solo para el personal (RLS). */
  getPetReports(): Promise<PetReport[]>;
  /** Lo que ya se avisó en la última hora, sin el lugar. */
  getRecentPetReports(): Promise<Pick<PetReport, "kind" | "species">[]>;
  /** Avisa a la caseta. `reporterId`: solo en el modo demo (en la base lo sabe la sesión y nadie lo lee). */
  reportPet(input: PetReportInput, photo: UploadedPhoto | undefined, reporterId: string): Promise<ChangeResult>;
  /** Lo cierra el personal; a quien avisó le llega qué se hizo. */
  closePetReport(id: string, outcome: Exclude<PetReportOutcome, "expired">, actorId: string): Promise<ChangeResult>;
  /** Solo para el personal, también si el aviso ya se cerró (el libro de novedades la adjunta). */
  getPetReportPhoto(id: string, thumb?: boolean): Promise<{ bytes: Uint8Array; type: string } | null>;
  /** Recordatorio general a las casas con esa mascota: uno por semana. */
  sendPetReminder(
    species: PetReminderSpecies,
    actorId: string,
  ): Promise<{ ok: true; units: number } | { ok: false; message: string }>;
  /** Si recibe los avisos de mascotas perdidas (lo elige en Mi Perfil). */
  getPetNotifications(personId: string): Promise<boolean>;
  setPetNotifications(personId: string, enabled: boolean): Promise<ChangeResult>;
};

/** Encomiendas. */
export type ParcelsStore = {
  /**
   * * Encomiendas. Las escriben solo las funciones de la base, que también avisan a quien corresponde; en el modo
   * * demo, cada método repite lo que hacen. Los permisos los revisan las Server Actions y otra vez la base.
   */
  getParcels(query: ParcelQuery): Promise<Parcel[]>;
  /** null si no existe o no la puede ver. */
  getParcel(id: string, viewer: ParcelViewer): Promise<Parcel | null>;
  /** Avisa al destinatario. `expectedId`: el anuncio que cumplió, que se borra. */
  registerParcel(input: ParcelInput, expectedId?: string): Promise<ChangeResult & { id?: string }>;
  setParcelPhoto(id: string, photo: NewPhoto): Promise<ChangeResult>;
  getParcelPhoto(
    id: string,
    viewer: ParcelViewer,
    thumb?: boolean,
  ): Promise<{ bytes: Uint8Array; type: string } | null>;
  /** Cambia la casa o el destinatario y avisa al correcto; con los mismos datos, confirma que estaba bien. */
  correctParcel(id: string, recipient: ParcelRecipient): Promise<ChangeResult>;
  /** "No es mío": avisa a conserjería. */
  rejectParcel(id: string): Promise<ChangeResult>;
  /** Persona de fuera que la puede retirar; null la quita. */
  authorizeParcel(id: string, authorized: ParcelAuthorization | null): Promise<ChangeResult>;
  /** `personId`: quién la retira; null, la persona autorizada. */
  deliverParcel(id: string, personId: string | null): Promise<ChangeResult>;
  noteParcelDelivery(id: string, note: string | undefined): Promise<ChangeResult>;
  closeParcel(id: string, reason: ParcelCloseReason, note: string | undefined): Promise<ChangeResult>;
  /** Anuncios: los de una persona o, sin `personId`, todos los que puede ver quien pide (el personal, todos). */
  getExpectedParcels(query: { personId?: string }): Promise<ExpectedParcel[]>;
  addExpectedParcel(input: ExpectedParcelInput, personId: string): Promise<ChangeResult>;
  deleteExpectedParcel(id: string, personId: string): Promise<ChangeResult>;
  /** La caseta no recibió una que el vecino pidió rechazar: queda en el historial y se le avisa. */
  refuseExpectedParcel(id: string): Promise<ChangeResult>;
  /** Cada cuántos días se recuerda una sin retirar y a los cuántos se avisa a la administración. */
  getParcelSettings(): Promise<ParcelSettings>;
  setParcelSettings(settings: ParcelSettings): Promise<ChangeResult>;
};

/** Conserje de turno y huella. */
export type ConciergesStore = {
  /**
   * * Conserje de turno, en la caseta (cuenta de conserjería). El turno de este equipo lo lleva cada petición:
   * * con Supabase, en la cabecera `x-concierge-shift` (la base lo valida); en el modo demo, en la cookie.
   */
  /** Quiénes se pueden identificar (sin RUT); vacía si el interruptor está apagado. */
  getConciergeRoster(): Promise<ConciergeRosterEntry[]>;
  /** El turno abierto en este equipo, o null. */
  getConciergeShift(): Promise<ConciergeShift | null>;
  /** Con el PIN correcto abre el turno (la primera vez, el PIN queda como el suyo). */
  startConciergeShift(conciergeId: string, pin: string): Promise<ConciergeShiftResult>;
  /** Un reemplazo que no está en la lista: queda pendiente, trabaja de inmediato y avisa a la gestión. */
  registerConciergeReplacement(input: ConciergeInput, pin: string): Promise<ConciergeShiftResult>;
  /** "Terminar mi turno": cierra el turno de este equipo. */
  endConciergeShift(): Promise<void>;
  /** Nombres de los conserjes (id → nombre), para la gestión y conserjería; vacío para el resto. */
  getConciergeNames(): Promise<Record<string, string>>;
  /** Gestión (administración, super administrador y el comité habilitado): vacía para el resto. */
  getConcierges(): Promise<Concierge[]>;
  createConcierge(input: ConciergeInput, kind: ConciergeKind): Promise<ChangeResult>;
  updateConcierge(id: string, input: ConciergeInput, kind: ConciergeKind): Promise<ChangeResult>;
  /** Pone o cambia su foto; sin `photo`, la quita. */
  setConciergePhoto(id: string, photo?: UploadedPhoto): Promise<ChangeResult>;
  /** La gestión ve cualquiera (`manager`); los demás, solo la de quien aparece en `getConciergesOnDuty()`. */
  getConciergePhoto(id: string, manager: boolean): Promise<{ bytes: Uint8Array; type: string } | null>;
  /** Para los vecinos: quién está de turno y quiénes ingresaron hoy. Vacío con la sección apagada. */
  getConciergesOnDuty(): Promise<ConciergeOnDuty[]>;
  /** Los turnos que empezaron en el período, del más antiguo al más reciente. Solo la administración: vacío para el resto. */
  getConciergeShiftHistory(range: { from: string; to: string }): Promise<ConciergeShiftHistory>;
  /** Aprueba o rechaza un reemplazo pendiente (rechazado, su turno se cierra). */
  reviewConcierge(id: string, approve: boolean): Promise<ChangeResult>;
  setConciergeActive(id: string, active: boolean): Promise<ChangeResult>;
  /** Borra su PIN: el próximo que escriba en la caseta queda como el suyo. */
  resetConciergePin(id: string): Promise<ChangeResult>;
  getConciergeSettings(): Promise<ConciergeSettings>;
  /** Solo la administración y el super administrador. */
  setConciergeSettings(settings: ConciergeSettings): Promise<ChangeResult>;
  /** Cómo llama el condominio al personal de la caseta (conserje o guardia); lo leen todos. */
  getBoothTerm(): Promise<BoothTerm>;
  /** Lo cambian la administración y el super administrador. */
  setBoothTerm(term: BoothTerm): Promise<ChangeResult>;
  getWorkInsurance(): Promise<WorkInsurance>;
  /** La cambian la administración y el super administrador. */
  setWorkInsurance(insurance: WorkInsurance): Promise<ChangeResult>;
  /** Acciones de la cuenta de conserjería sin conserje identificado en los últimos `days` días. */
  getUnidentifiedConciergeActions(days: number): Promise<number>;
  /**
   * * Huella de cada conserje: la caseta pide un QR (para registrarla, quien está de turno; para identificarse, quien
   * * ya la tiene) y espera a que el conserje ponga su huella en su celular.
   */
  createConciergePasskeyRequest(
    conciergeId: string,
    purpose: ConciergePasskeyPurpose,
  ): Promise<{ ok: true; id: string; expiresAt: string } | { ok: false; message: string }>;
  /** Lo que ve la caseta que mostró el QR (otra cuenta lo ve vencido). */
  getConciergePasskeyRequestStatus(id: string): Promise<ConciergePasskeyRequestStatus>;
  /** La gestión borra su huella (perdió o cambió el celular): vuelve al PIN. */
  removeConciergePasskey(conciergeId: string): Promise<ChangeResult>;
};

/** Modo mantención. */
export type DowntimeStore = {
  /**
   * * Modo mantención: la en curso o, si no hay, la próxima programada (null si no hay). Programar, encender,
   * * apagar y cancelar: solo el super administrador (lo revisa la base).
   */
  getDowntime(): Promise<Downtime | null>;
  /** Clave del enlace de acceso del super administrador durante la mantención (null para el resto). */
  getDowntimeAccessKey(): Promise<string | null>;
  /** ¿La clave es la de la mantención en curso o programada? Se consulta sin sesión. */
  isDowntimeKeyValid(key: string): Promise<boolean>;
  scheduleDowntime(input: DowntimeInput): Promise<ChangeResult>;
  startDowntime(reason: string | null): Promise<ChangeResult>;
  endDowntime(): Promise<ChangeResult>;
  cancelDowntime(): Promise<ChangeResult>;
};

/**
 * Lo que debe saber hacer cada almacenamiento (memoria del modo demo y Supabase). Solo lo usa
 * `lib/data.ts`, que elige uno según el modo; páginas y Server Actions llaman a `lib/data.ts`.
 */
export type DataStore = PeopleStore &
  SettingsStore &
  MaintenanceStore &
  ParkingStore &
  VisitorsStore &
  PrivacyStore &
  CertificatesStore &
  IndicatorsStore &
  WallStore &
  DirectoryStore &
  NotificationsStore &
  AnnouncementsStore &
  LogbookStore &
  PetsStore &
  ParcelsStore &
  ConciergesStore &
  DowntimeStore;

export type ConciergeShiftResult = { ok: true; shiftId: string; name: string } | { ok: false; message: string };

export type ToggleState = {
  disabled: readonly string[];
  enabled: readonly string[];
  /** Módulos y secciones contratados (`planKeys`); sin valor, todo lo de la config. */
  plan?: readonly string[];
};
