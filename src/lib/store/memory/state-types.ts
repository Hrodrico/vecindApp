import type { ParcelSettings } from "@/lib/parcels";
import type {
  AnnouncementTemplate,
  Downtime,
  LogbookEntry,
  LogbookPhrase,
  AppNotification,
  FrequentVisitor,
  MaintenanceRequest,
  CommunityDirectory,
  ParkingReservation,
  ExpectedParcel,
  Parcel,
  Announcement,
  Pet,
  PetNotice,
  PetRemoval,
  PetReport,
  PetReportOutcome,
  PetReportSpecies,
  Person,
  UpcomingEvent,
  Vehicle,
  VisitorEntry,
  VisitorPass,
  WorkPermit,
  WallComment,
  WallPost,
  WallTag,
  CertificateIssuer,
  CertificateImage,
  IssuedCertificate,
  Concierge,
  ConciergePasskeyCredential,
  ConciergePasskeyPurpose,
  ConciergeSettings,
  PrivacyContact,
  RetentionSettings,
  Unit,
  WorkInsurance,
} from "@/types/content";
import type { ToggleKey } from "@/types/site";
import type { PlanKey } from "@/lib/features";
import type { BoothTerm } from "@/lib/booth-terms";

export type StoredPost = Omit<WallPost, "likeCount" | "likedByMe" | "comments"> & { notify?: boolean };

/** Como la tabla notifications: de quién es cada una. */
export type StoredNotification = AppNotification & { personId: string };

/** Como en la base: los apoyos se guardan por persona y se cuentan al leer. */
export type StoredMaintenance = Omit<MaintenanceRequest, "supportCount" | "supportedByMe"> & { supporters: string[] };

/** Como en la base: las lecturas van aparte y un borrador aún no tiene fecha de publicación. */
export type StoredAnnouncement = Omit<Announcement, "read" | "publishedAt"> & { publishedAt?: string };

/** Foto guardada en memoria: la principal y, si llegó, su miniatura. */
export type StoredPhoto = { bytes: Uint8Array; type: string; thumb?: { bytes: Uint8Array; type: string } };

export type CertificateStore = {
  issuer: CertificateIssuer | null;
  signature: CertificateImage | null;
  logo: CertificateImage | null;
  nextFolio: number;
  issued: (IssuedCertificate & { requesterId: string; unitId: string })[];
};

/**
 * Almacenamiento del modo demo y de los tests: datos ficticios de `demo.ts` y reservas en memoria.
 * ! Se pierde al reiniciar el servidor y no se comparte entre instancias.
 */
export type Store = {
  reservations: ParkingReservation[];
  visitorEntries: VisitorEntry[];
  /** Libro de visitas frecuentes (todas, también las rechazadas y dadas de baja). */
  frequentVisitors: FrequentVisitor[];
  /** Acceso previo (todas, también las usadas y las anuladas). */
  visitorPasses: VisitorPass[];
  workPermits: (WorkPermit & { requestedBy: string })[];
  /** Cupos por vivienda (en la base, community_settings.frequent_visitors_per_unit). */
  frequentVisitorLimit: number;
  /** Plazos de conservación (en la base, community_settings.*_retention_months). */
  retention: RetentionSettings;
  /** Aviso de privacidad: el responsable y la versión que leyó cada persona. */
  privacy: { contact: PrivacyContact; reads: Map<string, string> };
  /** Certificado de residencia en PDF: emisor, firma, el próximo folio y los emitidos. */
  certificates: CertificateStore;
  wall: {
    tags: WallTag[];
    posts: StoredPost[];
    photos: Map<string, StoredPhoto & { postId: string }>;
    /** "<postId>:<personId>" */
    likes: Set<string>;
    comments: WallComment[];
    upcoming: UpcomingEvent[];
  };
  /** Módulos y secciones apagados desde la app. Lo que no aparece, sigue encendido. */
  disabledToggles: ToggleKey[];
  /** Secciones que parten apagadas (optInFeatures) y alguien encendió. */
  enabledToggles: ToggleKey[];
  /** Módulos y secciones contratados (en la base, community_settings.plan_toggles). */
  planToggles: PlanKey[];
  /** Copia editable del directorio; se carga la primera vez que se lee (ver loadDirectory). */
  directory?: CommunityDirectory;
  /**
   * Mantención de vecinos: copia editable de las personas y patentes de demo.ts.
   * ! La sesión del modo demo sigue leyendo demo.ts (panel "Demo"): estos cambios no la afectan.
   */
  people: Person[];
  vehicles: Vehicle[];
  /** Último ingreso por persona (sección Personal): en el modo demo nadie inicia sesión. */
  signIns: Record<string, string>;
  maintenance: {
    requests: StoredMaintenance[];
    photos: Map<string, StoredPhoto & { requestId: string }>;
  };
  /** Notificaciones de la campana (en la base las crean los triggers; aquí, cada método como ellos). */
  notifications: StoredNotification[];
  /** Quienes silenciaron los avisos del muro (en la base, notification_settings). */
  wallMuted: string[];
  /** Indicadores favoritos por persona (en la base, indicator_favorites). */
  indicatorFavorites: Record<string, string[]>;
  /** Conserje de turno: conserjes (con su PIN, que en la base va cifrado y aparte), turnos y configuración. */
  concierges: StoredConcierge[];
  conciergeShifts: StoredShift[];
  conciergePasskeyRequests: StoredPasskeyRequest[];
  conciergeSettings: ConciergeSettings;
  boothTerm: BoothTerm;
  workInsurance: WorkInsurance;
  /** Personas bloqueadas por el super administrador (en la base, blocked_people). */
  blocked: string[];
  /** Viviendas (copia de demo.ts: la administración marca cuáles son exteriores). */
  units: Unit[];
  /** Censo de mascotas, sus fotos y quienes silenciaron los avisos de perdidas. */
  pets: {
    pets: Pet[];
    photos: Map<string, StoredPhoto & { petId: string }>;
    muted: string[];
    /** Avisos a la casa; `senderId`, quien lo envió (nunca sale de aquí, como `created_by` en la base). */
    notices: (PetNotice & { senderId: string })[];
    removals: PetRemoval[];
    /** Avisos de los vecinos; `reporterId`, quien lo envió (tampoco sale de aquí). */
    reports: (Omit<PetReport, "hasPhoto"> & {
      reporterId: string;
      photo?: StoredPhoto;
      closedAt?: string;
      outcome?: PetReportOutcome;
    })[];
    reminders: { species: PetReportSpecies; sentAt: string }[];
  };
  /** Encomiendas, la foto de cada una (por el id de la encomienda) y las que alguien espera. */
  parcels: {
    parcels: Parcel[];
    photos: Map<string, StoredPhoto>;
    expected: ExpectedParcel[];
    settings: ParcelSettings;
  };
  /** Avisos (también los borradores, sin `publishedAt`), sus archivos y quién leyó cada uno. */
  announcements: {
    items: StoredAnnouncement[];
    photos: Map<string, StoredPhoto & { announcementId: string }>;
    documents: Map<string, Uint8Array>;
    reads: { announcementId: string; personId: string; readAt: string }[];
    templates: AnnouncementTemplate[];
  };
  /** Libro de novedades: registros (con sus versiones), sus fotos y las frases rápidas. */
  logbook: {
    entries: LogbookEntry[];
    photos: Map<string, StoredPhoto & { entryId: string }>;
    phrases: LogbookPhrase[];
  };
  /** Mantenciones de la app (en la base, downtimes), con la clave del enlace de acceso. */
  downtimes: (Downtime & { accessKey: string })[];
};

export type StoredConcierge = Omit<Concierge, "hasPin" | "hasPasskey" | "photo"> & {
  photo?: StoredPhoto & { version: string };
  pin?: string;
  failedAttempts: number;
  passkey?: ConciergePasskeyCredential;
  /** Como concierge_privacy_reads: la versión del aviso que leyó. */
  privacyNoticeRead?: string;
};

export type StoredShift = { id: string; conciergeId: string; startedAt: string; endsAt: string; endedAt?: string };

/** Como concierge_passkey_requests: el QR de la huella, de un solo uso y por 2 minutos. */
export type StoredPasskeyRequest = {
  id: string;
  conciergeId: string;
  purpose: ConciergePasskeyPurpose;
  challenge: string;
  expiresAt: string;
  completedAt?: string;
  shiftId?: string;
};
