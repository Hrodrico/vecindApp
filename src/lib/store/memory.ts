import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { activeSite, activeSiteId } from "@/sites";
import type { SystemTasks } from "@/lib/system-types";
import { overlaps, validateReservation } from "@/lib/parking";
import {
  canViewParcel,
  DEFAULT_PARCEL_SETTINGS,
  isParcelOwner,
  parcelPickups,
  parcelRecipients,
  pickupName,
  type ParcelSettings,
} from "@/lib/parcels";
import { permitActive, permitLimit, permitMessages, permitRanges, permitSpots } from "@/lib/work-permits";
import { overstaySlots } from "@/lib/visitors";
import { BLOCKED_MESSAGE, canBeBlocked, isUnitHolder } from "@/lib/residents";
import type {
  AnnouncementTemplate,
  Downtime,
  LogbookEntry,
  LogbookPhrase,
  AppNotification,
  FrequentVisitor,
  NotificationData,
  MaintenanceRequest,
  CommunityDirectory,
  DirectoryFile,
  ParkingReservation,
  ExpectedParcel,
  Parcel,
  ParcelRecipient,
  Announcement,
  AnnouncementPhoto,
  Pet,
  Person,
  PersonInput,
  Resident,
  ResidentRole,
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
} from "@/types/content";
import { certificateReady, MAX_CERTIFICATES_PER_DAY } from "@/lib/certificates";
import { formatDocument } from "@/lib/rut";
import type { ToggleKey } from "@/types/site";
import { COMMITTEE_GROUP_KEY } from "@/lib/directory";
import { isOptInToggle, planKeys, type PlanKey } from "@/lib/features";
import { canViewAnnouncement } from "@/lib/announcements";
import { addDays, localDate } from "@/lib/datetime";
import { canSeeMaintenance, isPending } from "@/lib/maintenance";
import { frequentCount, isActiveFrequent, MAX_FREQUENT_PLATES } from "@/lib/frequent-visitors";
import { MAX_ACTIVE_PASSES, passName } from "@/lib/visitor-passes";
import { shortName } from "@/lib/wall";
import { defaultRetention } from "@/lib/retention";
import { PRIVACY_NOTICE_VERSION } from "@/lib/privacy";
import {
  canViewIndicator,
  canViewSnapshot,
  FAVORITES_FULL_MESSAGE,
  indicatorMonths,
  isFavoriteKey,
  MAX_INDICATOR_FAVORITES,
  monthOf,
  type IndicatorMineMetric,
  type IndicatorMineRow,
} from "@/lib/indicators";
import { can } from "@/lib/roles";
import { demoIndicators } from "./demo-indicators";
import type {
  Concierge,
  ConciergePasskeyCredential,
  ConciergePasskeyPurpose,
  ConciergeSettings,
  PrivacyContact,
  RetentionSettings,
  Unit,
} from "@/types/content";
import {
  CONCIERGE_SHIFT_COOKIE,
  conciergeName,
  DEFAULT_CONCIERGE_SETTINGS,
  nextShiftChange,
  pinError,
} from "@/lib/concierges";
import {
  duplicateMessages,
  type ChangeResult,
  type ConciergeShiftResult,
  type DataStore,
  type MaintenanceViewer,
  type NewPhoto,
} from "./types";
import { DEFAULT_BOOTH_TERM, type BoothTerm } from "@/lib/booth-terms";

type StoredPost = Omit<WallPost, "likeCount" | "likedByMe" | "comments"> & { notify?: boolean };
/** Como la tabla notifications: de quién es cada una. */
type StoredNotification = AppNotification & { personId: string };
/** Lo que se entrega de una notificación: sin la persona, como la base (cada uno lee solo las suyas). */
function publicNotification(stored: StoredNotification): AppNotification {
  const copy: Partial<StoredNotification> = structuredClone(stored);
  delete copy.personId;
  return copy as AppNotification;
}
/** Como en la base: los apoyos se guardan por persona y se cuentan al leer. */
type StoredMaintenance = Omit<MaintenanceRequest, "supportCount" | "supportedByMe"> & { supporters: string[] };

/** Como en la base: las lecturas van aparte y un borrador aún no tiene fecha de publicación. */
type StoredAnnouncement = Omit<Announcement, "read" | "publishedAt"> & { publishedAt?: string };

/** Foto guardada en memoria: la principal y, si llegó, su miniatura. */
type StoredPhoto = { bytes: Uint8Array; type: string; thumb?: { bytes: Uint8Array; type: string } };

const storedPhoto = (photo: NewPhoto): StoredPhoto => ({
  bytes: photo.bytes,
  type: photo.type,
  thumb: photo.thumb && { bytes: photo.thumb.bytes, type: photo.thumb.type },
});

/** Sin miniatura (fotos antiguas), la principal. */
const photoVersion = (photo: StoredPhoto, thumb = false) =>
  thumb && photo.thumb ? photo.thumb : { bytes: photo.bytes, type: photo.type };

type CertificateStore = {
  issuer: CertificateIssuer | null;
  signature: CertificateImage | null;
  logo: CertificateImage | null;
  nextFolio: number;
  issued: (IssuedCertificate & { requesterId: string; unitId: string })[];
};
/** La sección "Certificado en PDF" encendida, como certificate_pdf_enabled() en la base. */
const certificatePdfEnabled = () =>
  store.enabledToggles.includes("residenceCertificatePdf") &&
  !store.disabledToggles.some((key) => key === "maintenance" || key === "residenceCertificate");

const emptyCertificates = (): CertificateStore => ({
  issuer: null,
  signature: null,
  logo: null,
  nextFolio: 1,
  issued: [],
});
/** Un certificado del registro, sin quién lo pidió (como en la base, que entrega solo su nombre). */
const issuedView = (certificate: CertificateStore["issued"][number]): IssuedCertificate => ({
  id: certificate.id,
  folio: certificate.folio,
  code: certificate.code,
  unitLabel: certificate.unitLabel,
  people: certificate.people.map((person) => ({ ...person })),
  purpose: certificate.purpose,
  requestedBy: certificate.requestedBy,
  issuedAt: certificate.issuedAt,
  expiresAt: certificate.expiresAt,
});

/**
 * Almacenamiento del modo demo y de los tests: datos ficticios de `demo.ts` y reservas en memoria.
 * ! Se pierde al reiniciar el servidor y no se comparte entre instancias.
 */
type Store = {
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
  /** Personas bloqueadas por el super administrador (en la base, blocked_people). */
  blocked: string[];
  /** Viviendas (copia de demo.ts: la administración marca cuáles son exteriores). */
  units: Unit[];
  /** Censo de mascotas, sus fotos y quienes silenciaron los avisos de perdidas. */
  pets: {
    pets: Pet[];
    photos: Map<string, StoredPhoto & { petId: string }>;
    muted: string[];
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

type StoredConcierge = Omit<Concierge, "hasPin" | "hasPasskey"> & {
  pin?: string;
  failedAttempts: number;
  passkey?: ConciergePasskeyCredential;
  /** Como concierge_privacy_reads: la versión del aviso que leyó. */
  privacyNoticeRead?: string;
};
type StoredShift = { id: string; conciergeId: string; endsAt: string; endedAt?: string };
/** Como concierge_passkey_requests: el QR de la huella, de un solo uso y por 2 minutos. */
type StoredPasskeyRequest = {
  id: string;
  conciergeId: string;
  purpose: ConciergePasskeyPurpose;
  challenge: string;
  expiresAt: string;
  completedAt?: string;
  shiftId?: string;
};

const demoConcierges = (): StoredConcierge[] =>
  (demo.concierges ?? []).map((input, i) => ({
    ...input,
    id: `conserje-${i + 1}`,
    status: "approved",
    lockedUntil: null,
    failedAttempts: 0,
    createdAt: new Date(0).toISOString(),
    // * Como las personas del demo, ya leyó el aviso; un reemplazo nuevo sí lo ve.
    privacyNoticeRead: PRIVACY_NOTICE_VERSION,
  }));

const { config, demo } = activeSite;

const DAY = 24 * 60 * 60 * 1000;
/** Días de visitas que ve la vivienda, como unit_visitor_entries() en la base. */
const UNIT_VISITOR_DAYS = 30;

const emptyPrivacy = () => ({
  contact: { controllerName: null, contactEmail: null } as PrivacyContact,
  reads: new Map<string, string>(),
});

const demoPeople = (): Person[] =>
  demo.residents.map((resident) => ({
    id: resident.id,
    name: resident.name,
    email: resident.email,
    role: resident.role,
    active: true,
    committeeResponsible: resident.committeeResponsible ?? false,
    committeePosition: resident.committeePosition,
    directoryPhone: false,
    memberships: resident.unitId ? [{ unitId: resident.unitId, relation: resident.relation ?? "owner" }] : [],
  }));
const demoVehicles = (): Vehicle[] =>
  (demo.vehicles ?? []).map((vehicle, i) => ({ id: `vehiculo-${i + 1}`, ...vehicle }));

/**
 * * Últimos ingresos ficticios para la sección Personal: la primera persona de algunos perfiles entró hace
 * * unas horas o días; conserjería y el encargado de eventos aún no, para ver "Nunca ha ingresado".
 */
const signInHoursAgo: Partial<Record<ResidentRole, number>> = { superadmin: 1, admin: 26, committee: 74 };
const demoSignIns = (): Record<string, string> =>
  Object.fromEntries(
    Object.entries(signInHoursAgo).flatMap(([role, hours]) => {
      const person = demo.residents.find((resident) => resident.role === role);
      return person ? [[person.id, new Date(Date.now() - hours * 3_600_000).toISOString()]] : [];
    }),
  );

/**
 * * Notificaciones de ejemplo para la demo: cada perfil del panel "Demo" ve algunas al entrar, armadas con los
 * * datos ficticios (solicitudes, viviendas, estacionamientos), así lo que avisan existe. Unas leídas y otras no.
 */
function demoNotifications(): StoredNotification[] {
  const now = Date.now();
  const hour = 3_600_000;
  const list: StoredNotification[] = [];
  const add = (personId: string, hoursAgo: number, read: boolean, data: NotificationData) => {
    const createdAt = new Date(now - hoursAgo * hour).toISOString();
    list.push({ ...data, id: `demo-aviso-${list.length + 1}`, personId, createdAt, readAt: read ? createdAt : null });
  };
  const byEmail = (email: string) => demo.residents.find((resident) => resident.email === email);
  const labelOf = (unitId?: string) => demo.units.find((unit) => unit.id === unitId)?.label ?? null;

  // * A quien reportó cada solicitud: su estado o la respuesta de la gestión.
  (demo.maintenance ?? []).forEach((request, i) => {
    const reporter = byEmail(request.reporterEmail);
    if (!reporter) return;
    const requestId = `mantencion-${i + 1}`;
    if (request.status === "open")
      add(reporter.id, 2 + i, false, {
        kind: "maintenance-reply",
        requestId,
        title: request.title,
        message: "Ya le avisamos al proveedor: pasa esta semana.",
      });
    else
      add(reporter.id, 5 + i, false, {
        kind: "maintenance-status",
        requestId,
        title: request.title,
        status: request.status,
        note: request.status === "resolved" ? "Quedó funcionando." : null,
      });
  });

  // * Las urgentes, a la administración.
  const urgent = (demo.maintenance ?? []).flatMap((request, i) =>
    request.priority === "urgent" ? [{ request, requestId: `mantencion-${i + 1}` }] : [],
  );
  const spot = config.parking.spots[config.parking.spots.length - 1];
  const tomorrow = Math.ceil(now / hour) * hour + 24 * hour;

  for (const person of demo.residents) {
    if (person.unitId) {
      if (spot)
        add(person.id, 3, false, {
          kind: "reservation-cancelled",
          spotId: spot.id,
          startsAt: new Date(tomorrow).toISOString(),
          endsAt: new Date(tomorrow + 2 * hour).toISOString(),
        });
      add(person.id, 50, true, {
        kind: "frequent-reviewed",
        unitLabel: labelOf(person.unitId) ?? "",
        visitorName: "Visita demo",
        approved: true,
        note: null,
      });
    }
    if (person.role === "admin") {
      const unit = demo.units[2];
      const neighbor = demo.residents.find((resident) => resident.unitId === demo.units[3]?.id);
      urgent.forEach(({ request, requestId }, i) =>
        add(person.id, 1 + i * 30, i > 0, {
          kind: "maintenance-urgent",
          requestId,
          title: request.title,
          unitLabel: request.scope === "unit" ? labelOf(request.unitId) : null,
        }),
      );
      // * Como alert_unclaimed_parcels(): las de demo.ts que ya pasaron el plazo.
      (demo.parcels ?? []).forEach((parcel, i) => {
        if (parcel.delivered || parcel.daysAgo < DEFAULT_PARCEL_SETTINGS.adminAlertDays) return;
        const recipient = demo.residents.find((resident) => resident.email === parcel.recipientEmail);
        add(person.id, 5, false, {
          kind: "parcel-unclaimed",
          parcelId: `encomienda-${i + 1}`,
          recipientName: recipient?.name ?? parcel.recipientName ?? "",
          unitLabel: labelOf(parcel.unitId) ?? "",
          days: parcel.daysAgo,
          letter: parcel.letter,
        });
      });
      if (unit)
        add(person.id, 4, false, { kind: "frequent-requested", unitLabel: unit.label, visitorName: "Visita demo" });
      if (neighbor)
        add(person.id, 26, true, {
          kind: "contact-change",
          personName: neighbor.name,
          unitLabel: labelOf(neighbor.unitId),
          change: "phone",
          value: "9 0000 0004",
        });
    }
  }
  return list;
}

/** Mascotas de demo.ts; la perdida la reportó el primer vecino de la casa (como el seed). */
const demoPets = (): Store["pets"] => ({
  pets: (demo.pets ?? []).map(({ lostNote, ...pet }, i) => {
    const owner = demo.residents.find((resident) => resident.unitId === pet.unitId);
    const lost = lostNote !== undefined;
    return {
      ...pet,
      id: `mascota-${i + 1}`,
      photos: [],
      active: true,
      lostAt: lost ? new Date().toISOString() : undefined,
      lostNote: lost ? lostNote : undefined,
      lostContactName: lost && owner ? shortName(owner.name) : undefined,
      createdAt: new Date(Date.now() - (i + 1) * 86_400_000).toISOString(),
    };
  }),
  photos: new Map(),
  muted: [],
});

/** Avisos de demo.ts, publicados por el perfil que indican. Con `daysAgo`, la fecha es relativa a hoy. */
const demoAnnouncements = (): Store["announcements"] => {
  const today = localDate(new Date(), config.timeZone);
  return {
    items: (demo.announcements ?? []).map(({ authorRole, daysAgo, eventInDays, visibleDays, ...item }, i) => ({
      ...item,
      id: `aviso-${i + 1}`,
      push: false,
      unitIds: item.unitIds ?? [],
      ...(eventInDays !== undefined && { eventOn: addDays(today, eventInDays) }),
      visibleUntil: addDays(today, visibleDays),
      authorRole,
      authorId: demo.residents.find((resident) => resident.role === authorRole)?.id,
      photos: [],
      publishedAt: new Date(Date.now() - daysAgo * 86_400_000 - (i + 1) * 1_800_000).toISOString(),
    })),
    photos: new Map(),
    documents: new Map(),
    reads: [],
    templates: demoTemplates(),
  };
};

/** Libro de demo.ts, anotado por la cuenta de conserjería; los reclamos respondidos, por la administración. */
const demoLogbook = (): Store["logbook"] => {
  const authorId = demo.residents.find((resident) => resident.role === "concierge")?.id ?? null;
  return {
    entries: (demo.logbook ?? []).map(({ hoursAgo, response, closed, ...item }, i) => {
      const at = new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
      const complaint = item.kind === "complaint";
      return {
        id: `libro-${i + 1}`,
        kind: item.kind,
        occurredAt: at,
        activity: item.activity,
        notes: item.notes ?? "",
        unitId: complaint ? (item.unitId ?? null) : null,
        status: complaint ? (closed ? "closed" : "open") : null,
        response: response ?? null,
        respondedAt: response ? at : null,
        responderRole: response ? "admin" : null,
        authorId,
        authorRole: "concierge",
        conciergeId: null,
        createdAt: at,
        editedAt: null,
        versions: [],
        photos: [],
      };
    }),
    photos: new Map(),
    phrases: (demo.logbookPhrases ?? []).map(({ text, notes = "" }, i) => ({ id: `frase-${i + 1}`, text, notes })),
  };
};

const demoTemplates = (): AnnouncementTemplate[] =>
  (demo.announcementTemplates ?? []).map((template, i) => ({ ...template, id: `rapido-${i + 1}` }));

/** Encomiendas de demo.ts, con el destinatario buscado por su correo. */
const demoParcels = (): Store["parcels"] => {
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000 - 3_600_000).toISOString();
  const byEmail = (email?: string) => demo.residents.find((resident) => resident.email === email);
  return {
    parcels: (demo.parcels ?? []).map(({ recipientEmail, recipientName, daysAgo: days, delivered, ...parcel }, i) => {
      const recipient = byEmail(recipientEmail);
      const pickup = recipient ?? demo.residents.find((resident) => resident.unitId === parcel.unitId);
      return {
        ...parcel,
        id: `encomienda-${i + 1}`,
        recipientId: recipient?.id,
        recipientName: recipient?.name ?? recipientName ?? "",
        forHolders: !recipient,
        important: parcel.letter,
        receivedAt: daysAgo(days),
        status: delivered ? "delivered" : "pending",
        ...(delivered && {
          deliveredAt: daysAgo(Math.max(days - 1, 0)),
          deliveredToId: pickup?.id,
          deliveredToName: pickup?.name,
        }),
      };
    }),
    photos: new Map(),
    expected: (demo.expectedParcels ?? []).map(({ personEmail, daysAhead, ...expected }, i) => ({
      ...expected,
      id: `esperada-${i + 1}`,
      personId: byEmail(personEmail)?.id ?? "",
      expectedOn: addDays(localDate(new Date(), config.timeZone), daysAhead),
    })),
    settings: DEFAULT_PARCEL_SETTINGS,
  };
};

/** Solicitudes de demo.ts, con quien reportó buscado por su correo. */
const emptyMaintenance = (): Store["maintenance"] => ({
  requests: (demo.maintenance ?? []).map(({ reporterEmail, ...request }, i) => {
    const reporter = demo.residents.find((resident) => resident.email === reporterEmail);
    return {
      ...request,
      id: `mantencion-${i + 1}`,
      reporterId: reporter?.id,
      reporterName: reporter?.name,
      // * Una por día hacia atrás, para que el orden por fecha se vea.
      createdAt: new Date(Date.now() - (i + 1) * 86_400_000).toISOString(),
      photos: [],
      updates: [],
      comments: [],
      supporters: [],
    };
  }),
  photos: new Map(),
});

/** Sin proveedor ni costo para quien no gestiona (en la base, RLS de maintenance_costs). */
function forViewer({ supporters, ...request }: StoredMaintenance, viewer: MaintenanceViewer): MaintenanceRequest {
  const copy = {
    ...structuredClone(request),
    supportCount: supporters.length,
    supportedByMe: supporters.includes(viewer.id),
  };
  if (viewer.manager) return copy;
  // * Como en la base: quién reportó, quién escribió y el costo solo los ve la gestión (o esa misma persona).
  const own = (id?: string) => (id === viewer.id ? id : undefined);
  return {
    ...copy,
    cost: undefined,
    reporterName: undefined,
    reporterId: own(copy.reporterId),
    comments: copy.comments.map((comment) => ({ ...comment, authorId: own(comment.authorId) })),
  };
}

function findMaintenance(id: string): StoredMaintenance | undefined {
  return store.maintenance.requests.find((request) => request.id === id);
}

/** Como el valor por defecto de la base. */
const DEFAULT_FREQUENT_LIMIT = 10;

/** Como remove_frequent_visitors_of() en la base: quien deja la vivienda deja de dar acceso. */
function removeFrequentVisitorsOf(personId: string, unitId?: string) {
  for (const visitor of store.frequentVisitors) {
    if (
      visitor.requestedBy === personId &&
      (unitId === undefined || visitor.unitId === unitId) &&
      isActiveFrequent(visitor)
    )
      visitor.status = "removed";
  }
}

const pendingPass = (pass: VisitorPass) => !pass.usedAt && !pass.cancelledAt;

/** Como cancel_visitor_passes_of() en la base. */
function cancelVisitorPassesOf(personId: string, unitId?: string) {
  for (const pass of store.visitorPasses) {
    if (pass.authorizedBy === personId && (unitId === undefined || pass.unitId === unitId) && pendingPass(pass))
      pass.cancelledAt = new Date().toISOString();
  }
}

/** Como add_work_permit_slots(): ocupa el estacionamiento o, si choca con otra reserva, no hace nada. */
function addPermitSlots(permit: WorkPermit & { requestedBy: string }, from: string, now: Date): ChangeResult {
  const ranges = permitRanges({ ...permit, startsOn: from }, now, config.timeZone);
  const spots = config.parking.spots.filter((spot) => spot.id === permit.spotId);
  if (!permitSpots(spots, current({ from: now }), ranges).length) return { ok: false, message: permitMessages.taken };
  for (const range of ranges)
    store.reservations.push({
      id: crypto.randomUUID(),
      spotId: permit.spotId,
      unitId: permit.unitId,
      residentId: permit.requestedBy,
      startsAt: range.startsAt.toISOString(),
      endsAt: range.endsAt.toISOString(),
      createdAt: now.toISOString(),
      permitId: permit.id,
    });
  return { ok: true };
}

/** Como release_work_permit_slots(): lo que ya ocupó queda en el historial. */
function closePermit(permit: WorkPermit, reason: string | undefined, now: Date) {
  permit.closedAt = now.toISOString();
  permit.closeReason = reason;
  store.reservations = store.reservations.filter((r) => r.permitId !== permit.id || new Date(r.startsAt) < now);
  for (const r of store.reservations)
    if (r.permitId === permit.id && new Date(r.endsAt) > now) r.endsAt = now.toISOString();
}

/** Como close_work_permits_of() en la base: quien deja la vivienda no sigue estacionando. */
function closeWorkPermitsOf(personId: string, unitId?: string) {
  const now = new Date();
  for (const permit of store.workPermits)
    if (
      permit.requestedBy === personId &&
      (unitId === undefined || permit.unitId === unitId) &&
      permitActive(permit, localDate(now, config.timeZone))
    )
      closePermit(permit, undefined, now);
}

/** Como unit_holders() en la base. */
const unitHolders = (unitId: string) =>
  store.people
    .filter((p) => p.active && p.memberships.some((m) => m.unitId === unitId && isUnitHolder(m.relation)))
    .map((p) => p.id);

function findActiveFrequent(id: string): FrequentVisitor | undefined {
  return store.frequentVisitors.find((visitor) => visitor.id === id && isActiveFrequent(visitor));
}

const frequentGone: ChangeResult = { ok: false, message: "Esa visita frecuente ya no existe." };

function frequentLimitReached(): ChangeResult {
  return { ok: false, message: `La vivienda llegó al máximo de ${store.frequentVisitorLimit} visitas frecuentes.` };
}

// * En globalThis para sobrevivir a la recarga de módulos de `next dev`.
const globalStore = globalThis as typeof globalThis & { __comunitaraStore?: Store };
const emptyWall = (): Store["wall"] => ({
  tags: [],
  posts: [],
  photos: new Map(),
  likes: new Set(),
  comments: [],
  upcoming: [],
});
const demoUnits = () => demo.units.map((unit) => ({ ...unit }));

const store: Store = (globalStore.__comunitaraStore ??= {
  reservations: [],
  visitorEntries: [],
  frequentVisitors: [],
  visitorPasses: [],
  workPermits: [],
  frequentVisitorLimit: DEFAULT_FREQUENT_LIMIT,
  retention: defaultRetention(),
  privacy: emptyPrivacy(),
  certificates: emptyCertificates(),
  wall: emptyWall(),
  disabledToggles: [],
  enabledToggles: [],
  planToggles: [...planKeys],
  people: demoPeople(),
  vehicles: demoVehicles(),
  signIns: demoSignIns(),
  maintenance: emptyMaintenance(),
  notifications: demoNotifications(),
  wallMuted: [],
  indicatorFavorites: {},
  concierges: demoConcierges(),
  conciergeShifts: [],
  conciergePasskeyRequests: [],
  conciergeSettings: { ...DEFAULT_CONCIERGE_SETTINGS },
  boothTerm: DEFAULT_BOOTH_TERM,
  blocked: [],
  units: demoUnits(),
  pets: demoPets(),
  parcels: demoParcels(),
  announcements: demoAnnouncements(),
  logbook: demoLogbook(),
  downtimes: [],
});
// * Un almacenamiento creado antes de agregar visitas o muro (recarga de `next dev`) no los tiene.
store.visitorEntries ??= [];
store.frequentVisitors ??= [];
store.visitorPasses ??= [];
store.workPermits ??= [];
store.frequentVisitorLimit ??= DEFAULT_FREQUENT_LIMIT;
store.retention ??= defaultRetention();
store.privacy ??= emptyPrivacy();
store.certificates ??= emptyCertificates();
store.wall ??= emptyWall();
store.people ??= demoPeople();
/** Las personas que trae el demo (no las que se crean en él): ya leyeron el aviso de privacidad. */
const demoPersonIds = new Set(demoPeople().map((person) => person.id));
store.vehicles ??= demoVehicles();
store.signIns ??= demoSignIns();
store.maintenance ??= emptyMaintenance();
store.enabledToggles ??= [];
store.notifications ??= demoNotifications();
store.wallMuted ??= [];
store.indicatorFavorites ??= {};
store.concierges ??= demoConcierges();
store.conciergeShifts ??= [];
store.conciergePasskeyRequests ??= [];
store.conciergeSettings ??= { ...DEFAULT_CONCIERGE_SETTINGS };
store.boothTerm ??= DEFAULT_BOOTH_TERM;
store.blocked ??= [];
store.units ??= demoUnits();
store.pets ??= demoPets();
store.parcels ??= demoParcels();
store.announcements ??= demoAnnouncements();
store.announcements.templates ??= demoTemplates();
store.logbook ??= demoLogbook();
store.downtimes ??= [];
// * Solicitudes creadas antes de los apoyos y las preguntas (recarga de `next dev`).
for (const request of store.maintenance.requests) {
  request.supporters ??= [];
  request.comments ??= [];
}

/** Mismos mensajes que la base para un dato repetido (únicos por condominio). */
function duplicateOf(input: PersonInput, exceptId?: string): ChangeResult | null {
  const others = store.people.filter((person) => person.id !== exceptId);
  if (input.email && others.some((person) => person.email === input.email))
    return { ok: false, message: duplicateMessages.email };
  if (input.rut && others.some((person) => person.rut === input.rut))
    return { ok: false, message: duplicateMessages.rut };
  if (input.foreignId && others.some((person) => person.foreignId === input.foreignId))
    return { ok: false, message: duplicateMessages.foreign_id };
  return null;
}

function findPerson(personId: string): Person {
  const person = store.people.find((p) => p.id === personId);
  if (!person) throw new Error("La persona no existe.");
  return person;
}

function current(options: { from: Date; unitId?: string }): ParkingReservation[] {
  return store.reservations
    .filter(
      (r) =>
        !r.cancelledAt &&
        new Date(r.endsAt) > options.from &&
        (options.unitId === undefined || r.unitId === options.unitId),
    )
    .toSorted((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** Agrega a una publicación sus me gusta y comentarios. */
function withActivity(post: StoredPost, viewerId: string): WallPost {
  const likes = [...store.wall.likes].filter((key) => key.startsWith(`${post.id}:`));
  return {
    ...post,
    likeCount: likes.length,
    likedByMe: likes.includes(`${post.id}:${viewerId}`),
    comments: store.wall.comments
      .filter((comment) => comment.postId === post.id)
      .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt)),
  };
}

/**
 * * Quién hace el cambio en el modo demo: la persona del panel "Demo" de esta petición. Los triggers de la
 * * base lo leen de la sesión; aquí, de getSession() (import diferido: session.ts usa este almacenamiento).
 * * Fuera de una petición (tests unitarios) no hay nadie: se comporta como el sistema.
 */
async function demoActor(): Promise<Person | null> {
  try {
    const { getSession } = await import("@/lib/session");
    const { resident } = await getSession();
    return store.people.find((person) => person.id === resident.id) ?? null;
  } catch {
    return null;
  }
}

const lostCleared = { lostAt: undefined, lostNote: undefined, lostContactName: undefined, lostContactPhone: undefined };

const newAccessKey = () => crypto.randomUUID().replaceAll("-", "");

/** Como current_downtime(): la en curso o, si no hay, la próxima programada. */
function currentDowntime() {
  const now = new Date();
  return store.downtimes
    .filter((item) => !item.endsAt || new Date(item.endsAt) > now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
}

/** El perfil elegido en el panel "Demo" (la persona guardada puede tener otro). */
async function demoSuperadmin(): Promise<boolean> {
  try {
    const { getSession } = await import("@/lib/session");
    return (await getSession()).resident.role === "superadmin";
  } catch {
    return false;
  }
}

const downtimeNotAllowed: ChangeResult = {
  ok: false,
  message: "Solo el super administrador maneja el modo mantención.",
};

/** Como notify_people(): a cada persona una vez, nunca a quien hizo el cambio. */
function notifyPeople(personIds: readonly (string | undefined)[], data: NotificationData, actorId?: string) {
  const createdAt = new Date().toISOString();
  for (const personId of new Set(personIds)) {
    if (!personId || personId === actorId) continue;
    store.notifications.push({ ...data, id: crypto.randomUUID(), personId, createdAt, readAt: null });
  }
}

/** Quien ya no es responsable del comité no conserva el aviso. */
function dropCommitteeNotice(personId: string) {
  store.notifications = store.notifications.filter(
    (notification) => !(notification.kind === "committee-responsible" && notification.personId === personId),
  );
}

/** Como drop_parcel_reminders() y drop_unclaimed_notice(): entregada o cerrada, esos avisos sobran. */
function dropParcelReminders(parcelId: string) {
  store.notifications = store.notifications.filter(
    (notification) =>
      !(
        (notification.kind === "parcel-reminder" || notification.kind === "parcel-unclaimed") &&
        notification.parcelId === parcelId
      ),
  );
}

/** Como notify_pet_found(): los avisos de "se perdió" dejan de enlazar a la ficha. */
function resolveLostPetNotices(petId: string, resolved: "found" | "inactive") {
  for (const notification of store.notifications) {
    if (notification.kind === "pet-lost" && notification.petId === petId && !notification.resolved) {
      notification.resolved = resolved;
    }
  }
}

/** Las notificaciones de un aviso, para corregirlas, cerrarlas o borrarlas con él. */
const isNoticeOf = (announcementId: string) => (notification: StoredNotification) =>
  (notification.kind === "announcement" || notification.kind === "announcement-alert") &&
  notification.announcementId === announcementId;

const findAnnouncement = (id: string) => store.announcements.items.find((item) => item.id === id);
const announcementGone: ChangeResult = { ok: false, message: "El aviso ya no existe." };

function withRead({ publishedAt, ...item }: StoredAnnouncement, personId: string): Announcement {
  return {
    ...item,
    publishedAt: publishedAt ?? "",
    read: store.announcements.reads.some((read) => read.announcementId === item.id && read.personId === personId),
  };
}

const peopleWithRole = (role: ResidentRole) =>
  store.people.filter((person) => person.role === role && person.active).map((person) => person.id);

/** Como logbook_readers(): la administración y los responsables del comité habilitados (sin bloquear). */
const logbookReaders = () => [
  ...peopleWithRole("admin"),
  ...(store.enabledToggles.includes("committeeLogbook")
    ? store.people
        .filter((p) => p.role === "committee" && p.active && p.committeeResponsible && !store.blocked.includes(p.id))
        .map((p) => p.id)
    : []),
];

const findLogbookEntry = (id: string) => store.logbook.entries.find((entry) => entry.id === id);
const logbookGone = { ok: false, message: "El registro ya no existe." } as const;
const byNewest = (a: LogbookEntry, b: LogbookEntry) => b.occurredAt.localeCompare(a.occurredAt);

const unitLabelOf = (unitId: string | undefined) => demo.units.find((unit) => unit.id === unitId)?.label ?? null;

/** Como notify_contact_change(): a la administración (salvo ella misma) y a conserjería si está encendido. */
function notifyContactChange(
  actor: Person,
  unitId: string | undefined,
  change: "phone" | "plate-added" | "plate-removed",
  value: string,
) {
  const recipients = [
    ...(actor.role === "admin" || actor.role === "superadmin" ? [] : peopleWithRole("admin")),
    ...(actor.role !== "concierge" && store.enabledToggles.includes("contactChangeConcierge")
      ? peopleWithRole("concierge")
      : []),
  ];
  const unitLabel = unitId
    ? unitLabelOf(unitId)
    : actor.memberships
        .map((m) => unitLabelOf(m.unitId))
        .filter(Boolean)
        .join(", ") || null;
  notifyPeople(recipients, { kind: "contact-change", personName: actor.name, unitLabel, change, value }, actor.id);
}

const findParcel = (id: string) => store.parcels.parcels.find((parcel) => parcel.id === id);
const parcelGone: ChangeResult = { ok: false, message: "La encomienda no existe." };
const parcelDone: ChangeResult = { ok: false, message: "La encomienda ya no está por entregar." };
const parcelRecipientIds = (parcel: Parcel) => parcelRecipients(parcel, store.people).map((person) => person.id);

/** Como pending_parcel() en la base. */
function pendingParcel(
  id: string,
): { parcel: Parcel; error?: undefined } | { parcel?: undefined; error: ChangeResult } {
  const parcel = findParcel(id);
  if (!parcel) return { error: parcelGone };
  return parcel.status === "pending" ? { parcel } : { error: parcelDone };
}

/** Como parcel_notice(): el nombre, solo si no es de la casa. */
const parcelNotice = (parcel: Parcel) => ({
  parcelId: parcel.id,
  packages: parcel.packages,
  courier: parcel.courier,
  courierOther: parcel.courierOther ?? null,
  refrigerated: parcel.refrigerated,
  letter: parcel.letter,
  recipientName: parcel.forHolders ? parcel.recipientName : null,
});

/** Como parcel_recipient_name(): el de la persona, que debe vivir en la casa, o el escrito. */
function recipientFields(recipient: ParcelRecipient) {
  if (recipient.recipientId === undefined)
    return { recipientId: undefined, recipientName: recipient.recipientName, forHolders: true };
  const person = store.people.find(
    (p) => p.id === recipient.recipientId && p.active && p.memberships.some((m) => m.unitId === recipient.unitId),
  );
  return person ? { recipientId: person.id, recipientName: person.name, forHolders: false } : null;
}

/** Como concierge_shift_enabled(): contratado y encendido en Administración. */
const conciergeShiftEnabled = () => config.features.conciergeShift && store.enabledToggles.includes("conciergeShift");

/** Como concierge_fingerprint_enabled(): la huella necesita además el conserje de turno. */
const conciergeFingerprintEnabled = () =>
  conciergeShiftEnabled() &&
  config.features.conciergeFingerprint &&
  store.enabledToggles.includes("conciergeFingerprint");

const PASSKEY_REQUEST_MS = 2 * 60_000;

/** Como open_concierge_passkey_request(): el QR sin usar, vigente, encendido y con el conserje en la lista. */
function openPasskeyRequest(
  id: string,
  purpose: ConciergePasskeyPurpose,
): { ok: true; request: StoredPasskeyRequest; concierge: StoredConcierge } | { ok: false; message: string } {
  const request = store.conciergePasskeyRequests.find((r) => r.id === id && r.purpose === purpose);
  if (!request || request.completedAt || new Date(request.expiresAt) <= new Date())
    return { ok: false, message: "El QR venció o ya se usó. Pide uno nuevo en la caseta." };
  if (!conciergeFingerprintEnabled()) return { ok: false, message: "La huella está apagada: usa tu PIN." };
  const concierge = findConcierge(request.conciergeId);
  if (!concierge || (concierge.status !== "approved" && concierge.status !== "pending"))
    return { ok: false, message: "Ese conserje ya no está en la lista." };
  return { ok: true, request, concierge };
}

/**
 * * El turno de este equipo: la cookie de la caseta (en la base, la cabecera x-concierge-shift), si sigue
 * * abierto y el interruptor está encendido. Fuera de una petición (tests unitarios) no hay turno.
 */
async function demoShift(at?: Date): Promise<StoredShift | null> {
  if (!conciergeShiftEnabled()) return null;
  try {
    const { cookies } = await import("next/headers");
    const id = (await cookies()).get(CONCIERGE_SHIFT_COOKIE)?.value;
    const now = at ?? (await demoNow());
    const shift = store.conciergeShifts.find((s) => s.id === id);
    return shift && !shift.endedAt && new Date(shift.endsAt) > now ? shift : null;
  } catch {
    return null;
  }
}

/**
 * * La hora en una petición: como createSupabaseClient(), connection() antes de leerla (Cache Components no deja
 * * leer `new Date()` al prerenderizar). Fuera de una petición (tests unitarios), la hora sin más.
 */
async function demoNow(): Promise<Date> {
  try {
    const { connection } = await import("next/server");
    await connection();
  } catch {
    // * Sin petición: nada que marcar como dinámico.
  }
  return new Date();
}

const findConcierge = (id: string) => store.concierges.find((c) => c.id === id);

function openShift(concierge: StoredConcierge): ConciergeShiftResult {
  const now = new Date();
  const shift: StoredShift = {
    id: crypto.randomUUID(),
    conciergeId: concierge.id,
    endsAt: nextShiftChange(now, store.conciergeSettings.shiftTimes, config.timeZone).toISOString(),
  };
  store.conciergeShifts.push(shift);
  return { ok: true, shiftId: shift.id, name: conciergeName(concierge) };
}

function pinLengthError(pin: string): ConciergeShiftResult | null {
  return pinError(pin, store.conciergeSettings.pinLength)
    ? { ok: false, message: "El PIN no tiene el largo correcto." }
    : null;
}

function closeShiftsOf(conciergeId: string) {
  const endedAt = new Date().toISOString();
  for (const shift of store.conciergeShifts)
    if (shift.conciergeId === conciergeId && !shift.endedAt) shift.endedAt = endedAt;
}

const conciergeGone: ChangeResult = { ok: false, message: "Ya no existe. Recarga la página." };

const isAdministration = (person: Person | null) => person?.role === "admin" || person?.role === "superadmin";
const frequentName = (visitor: FrequentVisitor) => `${visitor.firstName} ${visitor.lastName}`.trim();

export const memoryStore: DataStore = {
  async getUnits() {
    return store.units;
  },

  async getUnit(id) {
    return store.units.find((unit) => unit.id === id);
  },

  async setUnitExterior(unitId, exterior) {
    const unit = store.units.find((u) => u.id === unitId);
    if (!unit) return { ok: false, message: "La vivienda no existe." };
    unit.exterior = exterior;
    return { ok: true };
  },

  async getResidents() {
    return demo.residents;
  },

  async getPeople() {
    return structuredClone(store.people);
  },

  async getVehicles(options) {
    return store.vehicles.filter((vehicle) => !options?.unitId || vehicle.unitId === options.unitId);
  },

  async getUnitShortNames() {
    return store.people
      .filter((person) => person.active)
      .toSorted((a, b) => a.name.localeCompare(b.name, "es"))
      .flatMap((person) => person.memberships.map((m) => ({ unitId: m.unitId, name: shortName(person.name) })));
  },

  async getLastSignIns() {
    return { ...store.signIns };
  },

  async createPerson(input, membership) {
    const duplicate = duplicateOf(input);
    if (duplicate) return duplicate;
    const id = crypto.randomUUID();
    store.people.push({ ...input, id, active: true, memberships: membership ? [membership] : [] });
    return { ok: true, id };
  },

  async updatePerson(personId, input) {
    const duplicate = duplicateOf(input, personId);
    if (duplicate) return duplicate;
    // * Los campos opcionales que no vienen se borran (ej: pasó de RUT a pasaporte), como en la base.
    Object.assign(findPerson(personId), {
      email: undefined,
      phone: undefined,
      rut: undefined,
      foreignId: undefined,
      ...input,
    });
    // * Quien deja el comité deja de ser responsable y pierde su cargo y su forma (clear_committee_responsible() en la base).
    if (input.role !== "committee") {
      findPerson(personId).committeeResponsible = false;
      findPerson(personId).committeePosition = undefined;
      findPerson(personId).committeeForm = undefined;
      dropCommitteeNotice(personId);
    }
    return { ok: true };
  },

  async getOwnPhone(personId) {
    return store.people.find((person) => person.id === personId)?.phone;
  },

  async updateOwnPhone(personId, phone) {
    const person = store.people.find((p) => p.id === personId && p.active);
    if (!person) return { ok: false, message: "No se encontró tu cuenta." };
    const changed = person.phone !== phone;
    person.phone = phone;
    if (changed) notifyContactChange(person, undefined, "phone", phone);
    return { ok: true };
  },

  async getOwnDirectorySettings(personId) {
    const person = store.people.find((p) => p.id === personId);
    return {
      showPhone: Boolean(person?.directoryPhone),
      position: person?.committeePosition,
      form: person?.committeeForm,
    };
  },

  async setOwnCommitteeForm(personId, form) {
    const person = store.people.find((p) => p.id === personId && p.active && p.role === "committee");
    if (!person) return { ok: false, message: "Solo los integrantes del comité salen en el directorio." };
    person.committeeForm = form ?? undefined;
    return { ok: true };
  },

  async setOwnDirectoryPhone(personId, visible) {
    const person = store.people.find((p) => p.id === personId && p.active);
    if (!person) return { ok: false, message: "No se encontró tu cuenta." };
    person.directoryPhone = visible;
    return { ok: true };
  },

  async setPersonActive(personId, active) {
    const person = findPerson(personId);
    if (person.active && !active) {
      removeFrequentVisitorsOf(personId);
      cancelVisitorPassesOf(personId);
      closeWorkPermitsOf(personId);
    }
    person.active = active;
    return { ok: true };
  },

  async getBlockedPeople() {
    return [...store.blocked];
  },

  async isBlocked(personId) {
    return store.blocked.includes(personId);
  },

  async setPersonBlocked(personId, blocked) {
    const person = findPerson(personId);
    // * Como guard_blocked_people() en la base: solo vecinos; al personal se le da de baja en Equipo.
    if (!canBeBlocked(person.role))
      return { ok: false, message: "Solo se bloquea a vecinos; al personal se le da de baja en Equipo." };
    store.blocked = blocked
      ? [...new Set([...store.blocked, personId])]
      : store.blocked.filter((id) => id !== personId);
    return { ok: true };
  },

  async setMembership(personId, membership) {
    const person = findPerson(personId);
    person.memberships = [...person.memberships.filter((m) => m.unitId !== membership.unitId), membership];
    return { ok: true };
  },

  async removeMembership(personId, unitId) {
    const person = findPerson(personId);
    person.memberships = person.memberships.filter((m) => m.unitId !== unitId);
    removeFrequentVisitorsOf(personId, unitId);
    cancelVisitorPassesOf(personId, unitId);
    closeWorkPermitsOf(personId, unitId);
    return { ok: true };
  },

  async movePerson(personId, move) {
    const person = findPerson(personId);
    if (person.memberships.some((m) => m.unitId === move.toUnitId))
      return { ok: false, message: duplicateMessages.membership };
    // * Como move_person(): se lleva las visitas frecuentes elegidas (sin nuevo visto bueno) si caben en la nueva.
    const moving = store.frequentVisitors.filter(
      (v) =>
        move.frequentVisitorIds.includes(v.id) &&
        v.unitId === move.fromUnitId &&
        v.requestedBy === personId &&
        isActiveFrequent(v),
    );
    if (
      moving.length &&
      frequentCount(store.frequentVisitors, move.toUnitId) + moving.length > store.frequentVisitorLimit
    )
      return frequentLimitReached();
    const document = (v: FrequentVisitor) => v.rut ?? v.foreignId;
    const already = store.frequentVisitors
      .filter((v) => v.unitId === move.toUnitId && isActiveFrequent(v))
      .map(document);
    if (moving.some((v) => already.includes(document(v))))
      return { ok: false, message: duplicateMessages.frequentVisitor };
    for (const visitor of moving) visitor.unitId = move.toUnitId;
    removeFrequentVisitorsOf(personId, move.fromUnitId);
    cancelVisitorPassesOf(personId, move.fromUnitId);
    closeWorkPermitsOf(personId, move.fromUnitId);
    person.memberships = person.memberships.map((m) =>
      m.unitId === move.fromUnitId ? { unitId: move.toUnitId, relation: move.relation ?? m.relation } : m,
    );
    for (const vehicle of store.vehicles) {
      if (move.vehicleIds.includes(vehicle.id) && vehicle.unitId === move.fromUnitId) vehicle.unitId = move.toUnitId;
    }
    return { ok: true };
  },

  async addVehicle(unitId, plate) {
    if (store.vehicles.some((vehicle) => vehicle.plate === plate))
      return { ok: false, message: duplicateMessages.plate };
    store.vehicles.push({ id: crypto.randomUUID(), unitId, plate });
    // * Como notify_own_vehicle(): solo si quien la agrega vive ahí (Mi Perfil).
    const actor = await demoActor();
    if (actor?.memberships.some((m) => m.unitId === unitId)) notifyContactChange(actor, unitId, "plate-added", plate);
    return { ok: true };
  },

  async getMaintenanceRequests({ viewer, statuses, scope, page, perPage }) {
    const visible = store.maintenance.requests
      .filter((r) => canSeeMaintenance(r, viewer) && statuses.includes(r.status) && (!scope || r.scope === scope))
      // * Urgentes primero y luego las más recientes (igual que la consulta de Supabase).
      .toSorted((a, b) =>
        a.priority === b.priority ? b.createdAt.localeCompare(a.createdAt) : a.priority === "urgent" ? -1 : 1,
      );
    const requests = visible
      .slice((page - 1) * perPage, page * perPage)
      .map((r) => ({ ...forViewer(r, viewer), updates: [], comments: [] }));
    return { requests, total: visible.length };
  },

  async getMaintenanceRequest(id, viewer) {
    const request = findMaintenance(id);
    return request && canSeeMaintenance(request, viewer) ? forViewer(request, viewer) : null;
  },

  async createMaintenanceRequest(input, reporter) {
    const id = crypto.randomUUID();
    store.maintenance.requests.push({
      ...input,
      id,
      status: "open",
      reporterId: reporter.id,
      reporterName: reporter.name,
      createdAt: new Date().toISOString(),
      photos: [],
      updates: [],
      comments: [],
      supporters: [],
    });
    if (input.priority === "urgent")
      notifyPeople(
        peopleWithRole("admin"),
        { kind: "maintenance-urgent", requestId: id, title: input.title, unitLabel: unitLabelOf(input.unitId) },
        reporter.id,
      );
    return id;
  },

  async addMaintenancePhoto(requestId, photo, kind = "report") {
    const request = findMaintenance(requestId);
    if (!request) throw new Error("La solicitud no existe.");
    const id = crypto.randomUUID();
    store.maintenance.photos.set(id, { requestId, ...storedPhoto(photo) });
    request.photos.push({ id, width: photo.width, height: photo.height, sortOrder: photo.sortOrder, kind });
  },

  async getMaintenancePhoto(photoId, thumb) {
    const photo = store.maintenance.photos.get(photoId);
    return photo ? photoVersion(photo, thumb) : null;
  },

  // * Como change_maintenance_status() y el trigger de la base: fechas según el estado e historial.
  async changeMaintenanceStatus(id, change, author) {
    const request = findMaintenance(id);
    if (!request) return { ok: false, message: "La solicitud ya no existe." };
    const now = new Date().toISOString();
    if (change.status === "in_progress" && !request.startedAt) request.startedAt = now;
    request.resolvedAt = change.status === "resolved" || change.status === "discarded" ? now : undefined;
    // * Al reabrirse, la confirmación anterior ya no vale (trigger set_maintenance_author).
    if (isPending(change.status)) {
      request.confirmedAt = undefined;
      request.confirmedByReporter = undefined;
    }
    request.status = change.status;
    if (change.assignee) request.assignee = change.assignee;
    request.updates.push({
      id: crypto.randomUUID(),
      status: change.status,
      note: change.note,
      authorName: author.name,
      createdAt: now,
    });
    if (change.provider !== undefined || change.amount !== undefined) {
      request.cost = {
        provider: change.provider ?? request.cost?.provider,
        amount: change.amount ?? request.cost?.amount,
      };
    }
    const actor = await demoActor();
    notifyPeople(
      [request.reporterId],
      {
        kind: "maintenance-status",
        requestId: id,
        title: request.title,
        status: change.status,
        note: change.note ?? null,
      },
      actor?.id,
    );
    return { ok: true };
  },

  async updateMaintenanceDetails(id, details) {
    const request = findMaintenance(id);
    if (!request) return { ok: false, message: "La solicitud ya no existe." };
    Object.assign(request, details, { unitId: details.scope === "unit" ? details.unitId : undefined });
    return { ok: true };
  },

  // * Lo mismo que las políticas de maintenance_supports: solo comunes pendientes.
  async setMaintenanceSupport(requestId, personId, supported) {
    // * Como reject_blocked_author() en la base: una persona bloqueada no apoya.
    if (supported && store.blocked.includes(personId)) return { ok: false, message: BLOCKED_MESSAGE };
    const request = findMaintenance(requestId);
    if (!request || request.scope !== "common" || !isPending(request.status))
      return { ok: false, message: "Solo se apoya un problema común pendiente." };
    request.supporters = request.supporters.filter((id) => id !== personId);
    if (supported) request.supporters.push(personId);
    return { ok: true };
  },

  async addMaintenanceComment(requestId, body, author) {
    if (store.blocked.includes(author.id)) return { ok: false, message: BLOCKED_MESSAGE };
    const request = findMaintenance(requestId);
    if (!request) return { ok: false, message: "La solicitud ya no existe." };
    request.comments.push({
      id: crypto.randomUUID(),
      body,
      authorId: author.id,
      // * Como set_maintenance_author(): el nombre de un vecino lo leería todo el condominio.
      authorName: author.manager ? author.name : undefined,
      byReporter: author.id === request.reporterId,
      createdAt: new Date().toISOString(),
    });
    if (author.manager)
      notifyPeople(
        [request.reporterId],
        { kind: "maintenance-reply", requestId, title: request.title, message: body.slice(0, 300) },
        author.id,
      );
    return { ok: true };
  },

  // * Como edit_own_maintenance() y withdraw_own_maintenance(): solo quien reportó y mientras siga abierta.
  async editOwnMaintenance(requestId, personId, input) {
    const request = findMaintenance(requestId);
    if (!request || request.reporterId !== personId || request.status !== "open")
      return { ok: false, message: "Solo quien la reportó la edita, y mientras siga abierta." };
    Object.assign(request, input);
    return { ok: true };
  },

  async withdrawOwnMaintenance(requestId, personId) {
    const request = findMaintenance(requestId);
    if (!request || request.reporterId !== personId || request.status !== "open")
      return { ok: false, message: "Solo quien la reportó la retira, y mientras siga abierta." };
    const now = new Date().toISOString();
    request.status = "discarded";
    request.resolvedAt = now;
    request.updates.push({
      id: crypto.randomUUID(),
      status: "discarded",
      note: "Retirada por quien la reportó.",
      createdAt: now,
    });
    return { ok: true };
  },

  // * Como confirm_maintenance(): quien reportó confirma o reabre; la gestión solo la cierra.
  async confirmMaintenance(requestId, answer, actor) {
    const request = findMaintenance(requestId);
    if (!request || request.status !== "resolved" || request.confirmedAt)
      return { ok: false, message: "La solicitud no está resuelta o ya se confirmó." };
    const now = new Date().toISOString();
    if (request.reporterId === actor.id) {
      if (answer.ok) {
        request.confirmedAt = now;
        request.confirmedByReporter = true;
      } else {
        request.status = "open";
        request.resolvedAt = undefined;
        request.updates.push({
          id: crypto.randomUUID(),
          status: "open",
          note: answer.note || "Quien la reportó indica que no quedó resuelto.",
          createdAt: now,
        });
      }
      return { ok: true };
    }
    if (actor.manager && answer.ok) {
      request.confirmedAt = now;
      request.confirmedByReporter = false;
      return { ok: true };
    }
    return { ok: false, message: "Solo quien la reportó confirma; la gestión solo la cierra." };
  },

  async getMaintenanceReporterEmail(requestId) {
    const reporterId = findMaintenance(requestId)?.reporterId;
    return store.people.find((person) => person.id === reporterId && person.active)?.email ?? null;
  },

  async getHousehold(unitId) {
    return store.people
      .filter((person) => person.active && person.memberships.some((m) => m.unitId === unitId))
      .map(({ id, name, rut, foreignId }) => ({ id, name, rut, foreignId }))
      .toSorted((a, b) => a.name.localeCompare(b.name));
  },

  async getAdministrationEmails() {
    return store.people
      .filter((person) => person.role === "admin" && person.active && person.email)
      .map((person) => person.email as string);
  },

  // * El modo demo no tiene cuentas: no hay passkeys ni app de códigos.
  async getLoginPasskeyEnabled() {
    return false;
  },

  async getSecureLogins() {
    return {};
  },

  async getSecureLoginUsage() {
    return { totp: 0, passkeys: 0 };
  },

  async resetSecureLogin() {
    return { ok: false, message: "En el modo demo no hay ingreso seguro que restablecer." };
  },

  async getContactChangeConciergeEmails() {
    return [
      ...new Set(
        store.people
          .filter((person) => person.role === "concierge" && person.active && person.email)
          .map((person) => person.email as string),
      ),
    ];
  },

  // * La auditoría la escriben los triggers de la base: el modo demo no la tiene.
  async getAuditLog() {
    return { entries: [], total: 0 };
  },

  async deleteVehicle(vehicleId) {
    const vehicle = store.vehicles.find((v) => v.id === vehicleId);
    store.vehicles = store.vehicles.filter((v) => v.id !== vehicleId);
    const actor = await demoActor();
    if (vehicle && actor?.memberships.some((m) => m.unitId === vehicle.unitId))
      notifyContactChange(actor, vehicle.unitId, "plate-removed", vehicle.plate);
    return { ok: true };
  },

  // * En el modo demo nadie inicia sesión: el perfil se elige con el panel Demo (ver lib/session.ts).
  async getCurrentMember() {
    return null;
  },

  async getParkingReservations(options) {
    return current(options);
  },

  // * Como parking_busy_slots(): también las visitas pasadas de plazo que siguen dentro.
  async getBusySlots(from) {
    return [
      ...current({ from }).map(({ spotId, startsAt, endsAt }) => ({ spotId, startsAt, endsAt })),
      ...overstaySlots(store.visitorEntries, store.reservations, from),
    ].toSorted((a, b) => a.startsAt.localeCompare(b.startsAt));
  },

  async getParkingRules() {
    return { ...demo.parkingRules };
  },

  async reserveParkingSpot(request, now) {
    const error = validateReservation(request, {
      now,
      spots: config.parking.spots,
      rules: demo.parkingRules,
      reservations: store.reservations,
    });
    if (error) return { ok: false, error };

    const reservation: ParkingReservation = {
      id: crypto.randomUUID(),
      spotId: request.spotId,
      unitId: request.unitId,
      residentId: request.residentId,
      startsAt: request.startsAt.toISOString(),
      endsAt: request.endsAt.toISOString(),
      createdAt: now.toISOString(),
    };
    store.reservations.push(reservation);
    return { ok: true, reservation };
  },

  async cancelParkingReservation(id, unitId, now) {
    const reservation = store.reservations.find((r) => r.id === id);
    if (!reservation || reservation.unitId !== unitId || reservation.cancelledAt || reservation.permitId) return false;
    if (new Date(reservation.endsAt) <= now) return false;

    if (new Date(reservation.startsAt) > now) reservation.cancelledAt = now.toISOString();
    else reservation.endsAt = now.toISOString();
    return true;
  },

  async staffCancelParkingReservation(id, now) {
    const reservation = store.reservations.find((r) => r.id === id);
    if (!reservation || reservation.cancelledAt || reservation.permitId || new Date(reservation.endsAt) <= now)
      return null;
    const before = { ...reservation };
    if (new Date(reservation.startsAt) > now) {
      reservation.cancelledAt = now.toISOString();
      const actor = await demoActor();
      notifyPeople(
        [reservation.residentId],
        {
          kind: "reservation-cancelled",
          spotId: reservation.spotId,
          startsAt: reservation.startsAt,
          endsAt: reservation.endsAt,
        },
        actor?.id,
      );
    } else reservation.endsAt = now.toISOString();
    return before;
  },

  async getVisitorEntries({ unitId, from, to, open, limit }) {
    return store.visitorEntries
      .filter(
        (entry) =>
          (unitId === undefined || entry.unitId === unitId) &&
          (from === undefined || new Date(entry.enteredAt) >= from) &&
          (to === undefined || new Date(entry.enteredAt) < to) &&
          (!open || !entry.exitedAt),
      )
      .toSorted((a, b) => b.enteredAt.localeCompare(a.enteredAt))
      .slice(0, limit);
  },

  // * Repite unit_visitor_entries(): 30 días como máximo y sin los datos que solo ve la caseta.
  async getUnitVisitorEntries(unitId, from) {
    const since = Math.max(from.getTime(), Date.now() - UNIT_VISITOR_DAYS * DAY);
    return store.visitorEntries
      .filter((entry) => entry.unitId === unitId && new Date(entry.enteredAt).getTime() >= since)
      .toSorted((a, b) => b.enteredAt.localeCompare(a.enteredAt))
      .map((entry) => ({
        ...entry,
        rut: undefined,
        foreignId: undefined,
        phone: undefined,
        notes: undefined,
        entryConciergeId: undefined,
        exitConciergeId: undefined,
      }));
  },

  async getVisitorPasses({ id, unitId, from, to }) {
    return structuredClone(
      store.visitorPasses
        .filter(
          (pass) =>
            (id === undefined || pass.id === id) &&
            (unitId === undefined || pass.unitId === unitId) &&
            (from === undefined || pass.visitOn >= from) &&
            (to === undefined || pass.visitOn <= to),
        )
        .toSorted((a, b) => a.visitOn.localeCompare(b.visitOn) || a.firstName.localeCompare(b.firstName, "es")),
    );
  },

  async createVisitorPass(input, personId, today) {
    const active = store.visitorPasses.filter(
      (pass) => pass.unitId === input.unitId && pass.visitOn >= today && pendingPass(pass),
    );
    if (active.length >= MAX_ACTIVE_PASSES)
      return {
        ok: false,
        message: `La vivienda ya tiene ${MAX_ACTIVE_PASSES} visitas autorizadas. Anula alguna para agregar otra.`,
      };
    const repeated = active.some(
      (pass) => pass.visitOn === input.visitOn && pass.rut === input.rut && pass.foreignId === input.foreignId,
    );
    if (repeated) return { ok: false, message: duplicateMessages.visitorPass };
    const id = crypto.randomUUID();
    store.visitorPasses.push({ ...input, id, authorizedBy: personId });
    if (input.company)
      notifyPeople(
        peopleWithRole("admin"),
        {
          kind: "contractor-authorized",
          unitLabel: unitLabelOf(input.unitId) ?? input.unitId,
          company: input.company,
          visitorName: passName(input),
          visitOn: input.visitOn,
        },
        personId,
      );
    return { ok: true, id };
  },

  async cancelVisitorPass(id) {
    const pass = store.visitorPasses.find((p) => p.id === id);
    if (!pass || !pendingPass(pass)) return { ok: false, message: "Esa autorización ya se usó o se anuló." };
    pass.cancelledAt = new Date().toISOString();
    return { ok: true };
  },

  async getWorkPermits({ unitId }) {
    return store.workPermits
      .filter((permit) => unitId === undefined || permit.unitId === unitId)
      .map((permit) => ({ ...permit }))
      .toSorted((a, b) => a.startsOn.localeCompare(b.startsOn));
  },

  async createWorkPermit(input, actor, now) {
    const today = localDate(now, config.timeZone);
    const limit = permitLimit(input, store.workPermits, { ...actor, today, timeZone: config.timeZone });
    if (limit) return { ok: false, message: limit };
    const permit = { ...input, id: crypto.randomUUID(), requestedBy: actor.personId };
    const added = addPermitSlots(permit, permit.startsOn, now);
    if (!added.ok) return added;
    store.workPermits.push(permit);
    notifyPeople(
      actor.isHolder ? peopleWithRole("admin") : unitHolders(input.unitId),
      {
        kind: actor.isHolder ? "work-permit-requested" : "work-permit-granted",
        unitLabel: unitLabelOf(input.unitId) ?? input.unitId,
        spotId: input.spotId,
        startsOn: input.startsOn,
        endsOn: input.endsOn,
      },
      actor.personId,
    );
    return { ok: true };
  },

  async closeWorkPermit(id, reason, actor, now) {
    const permit = store.workPermits.find((p) => p.id === id);
    if (!permit || !permitActive(permit, localDate(now, config.timeZone)))
      return { ok: false, message: permitMessages.ended };
    closePermit(permit, reason, now);
    if (reason)
      notifyPeople(
        unitHolders(permit.unitId),
        { kind: "work-permit-cancelled", spotId: permit.spotId, reason },
        actor.personId,
      );
    return { ok: true };
  },

  async extendWorkPermit(id, until, actor, now) {
    const permit = store.workPermits.find((p) => p.id === id);
    if (!permit || !permitActive(permit, localDate(now, config.timeZone)))
      return { ok: false, message: permitMessages.ended };
    const added = addPermitSlots({ ...permit, endsOn: until }, addDays(permit.endsOn, 1), now);
    if (!added.ok) return added;
    permit.endsOn = until;
    notifyPeople(
      unitHolders(permit.unitId),
      { kind: "work-permit-extended", spotId: permit.spotId, endsOn: until },
      actor.personId,
    );
    return { ok: true };
  },

  async getFrequentVisitors({ unitId, statuses }) {
    return structuredClone(
      store.frequentVisitors
        .filter((visitor) => (unitId === undefined || visitor.unitId === unitId) && statuses.includes(visitor.status))
        .toSorted((a, b) => a.firstName.localeCompare(b.firstName, "es") || a.lastName.localeCompare(b.lastName, "es")),
    );
  },

  async requestFrequentVisitor({ plates, ...input }, actor) {
    if (frequentCount(store.frequentVisitors, input.unitId) >= store.frequentVisitorLimit)
      return frequentLimitReached();
    if (plates.length > MAX_FREQUENT_PLATES)
      return { ok: false, message: `Como máximo ${MAX_FREQUENT_PLATES} patentes por visita frecuente.` };
    const repeated = store.frequentVisitors.some(
      (v) =>
        v.unitId === input.unitId &&
        isActiveFrequent(v) &&
        ((input.rut && v.rut === input.rut) || (input.foreignId && v.foreignId === input.foreignId)),
    );
    if (repeated) return { ok: false, message: duplicateMessages.frequentVisitor };
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    store.frequentVisitors.push({
      ...input,
      id,
      status: actor.admin ? "approved" : "pending",
      plates: plates.map((plate) => ({ id: crypto.randomUUID(), plate, approved: actor.admin })),
      ...(actor.admin ? { reviewedAt: now } : { requestedBy: actor.personId }),
      createdAt: now,
    });
    if (!actor.admin)
      notifyPeople(
        peopleWithRole("admin"),
        {
          kind: "frequent-requested",
          unitLabel: unitLabelOf(input.unitId) ?? input.unitId,
          visitorName: `${input.firstName} ${input.lastName}`.trim(),
        },
        actor.personId,
      );
    return { ok: true, id };
  },

  async addFrequentVisitorPlate(id, plate, actor) {
    const visitor = findActiveFrequent(id);
    if (!visitor) return frequentGone;
    if (visitor.plates.length >= MAX_FREQUENT_PLATES)
      return { ok: false, message: `Como máximo ${MAX_FREQUENT_PLATES} patentes por visita frecuente.` };
    if (visitor.plates.some((p) => p.plate === plate))
      return { ok: false, message: "Esa patente ya está en la visita frecuente." };
    visitor.plates.push({ id: crypto.randomUUID(), plate, approved: actor.admin });
    if (!actor.admin && visitor.status === "approved")
      notifyPeople(
        peopleWithRole("admin"),
        {
          kind: "frequent-plate-requested",
          unitLabel: unitLabelOf(visitor.unitId) ?? visitor.unitId,
          visitorName: frequentName(visitor),
          plate,
        },
        actor.personId,
      );
    return { ok: true };
  },

  async removeFrequentVisitorPlate(plateId) {
    const visitor = store.frequentVisitors.find((v) => isActiveFrequent(v) && v.plates.some((p) => p.id === plateId));
    if (!visitor) return { ok: false, message: "Esa patente ya no existe." };
    const plate = visitor.plates.find((p) => p.id === plateId);
    visitor.plates = visitor.plates.filter((p) => p.id !== plateId);
    const actor = await demoActor();
    if (plate && actor && !isAdministration(actor))
      notifyPeople(
        peopleWithRole("admin"),
        {
          kind: "frequent-plate-removed",
          unitLabel: unitLabelOf(visitor.unitId) ?? visitor.unitId,
          visitorName: frequentName(visitor),
          plate: plate.plate,
        },
        actor.id,
      );
    return { ok: true };
  },

  async removeFrequentVisitor(id, actor) {
    const visitor = findActiveFrequent(id);
    if (!visitor) return frequentGone;
    visitor.status = "removed";
    if (!actor.admin)
      notifyPeople(
        peopleWithRole("admin"),
        {
          kind: "frequent-removed",
          unitLabel: unitLabelOf(visitor.unitId) ?? visitor.unitId,
          visitorName: frequentName(visitor),
        },
        actor.personId,
      );
    return { ok: true };
  },

  async reviewFrequentVisitor(id, approve, note) {
    const visitor = findActiveFrequent(id);
    if (!visitor) return frequentGone;
    visitor.plates = approve
      ? visitor.plates.map((p) => ({ ...p, approved: true }))
      : visitor.plates.filter((p) => p.approved);
    const wasPending = visitor.status === "pending";
    if (wasPending) visitor.status = approve ? "approved" : "rejected";
    visitor.reviewedAt = new Date().toISOString();
    visitor.reviewNote = note;
    if (wasPending)
      notifyPeople([visitor.requestedBy], {
        kind: "frequent-reviewed",
        unitLabel: unitLabelOf(visitor.unitId) ?? visitor.unitId,
        visitorName: frequentName(visitor),
        approved: approve,
        note: note ?? null,
      });
    return { ok: true };
  },

  async getFrequentVisitorLimit() {
    return store.frequentVisitorLimit;
  },

  async setFrequentVisitorLimit(limit) {
    store.frequentVisitorLimit = limit;
    return { ok: true };
  },

  async getRetentionSettings() {
    return { ...store.retention };
  },

  async setRetentionSettings(settings) {
    store.retention = { ...settings };
    return { ok: true };
  },

  async getPublicPrivacyNotice() {
    return { ...store.privacy.contact, retention: { ...store.retention } };
  },

  async setPrivacyContact(contact) {
    store.privacy.contact = { ...contact };
    return { ok: true };
  },

  /**
   * * Las personas del demo ya lo leyeron: así los E2E y la demo publicada entran directo. Una persona creada en la
   * * demo (Vecinos, Equipo) parte sin leerlo, como en la base.
   */
  async getPrivacyNoticeRead(personId) {
    return store.privacy.reads.get(personId) ?? (demoPersonIds.has(personId) ? PRIVACY_NOTICE_VERSION : null);
  },

  async readPrivacyNotice(personId, version) {
    store.privacy.reads.set(personId, version);
    return { ok: true };
  },

  async getCertificateIssuer() {
    return store.certificates.issuer && { ...store.certificates.issuer };
  },

  async setCertificateIssuer(issuer) {
    store.certificates.issuer = { ...issuer };
    return { ok: true };
  },

  async getCertificateSignature() {
    return store.certificates.signature && { ...store.certificates.signature };
  },

  async setCertificateSignature(signature) {
    store.certificates.signature = signature && { ...signature };
    return { ok: true };
  },

  async getCertificateLogo() {
    return store.certificates.logo && { ...store.certificates.logo };
  },

  async setCertificateLogo(logo) {
    store.certificates.logo = logo && { ...logo };
    return { ok: true };
  },

  // * Repite issue_residence_certificate(): la sección encendida, personas de la vivienda, datos y firma cargados.
  async issueResidenceCertificate({ unitId, personIds, purpose, requesterId }) {
    const { issuer, signature, logo } = store.certificates;
    if (!certificatePdfEnabled()) return { ok: false, message: "El certificado en PDF está desactivado." };
    const requester = store.people.find((person) => person.id === requesterId && person.active);
    if (!requester?.memberships.some((m) => m.unitId === unitId))
      return { ok: false, message: "Solo se emite para tu propia vivienda." };
    const household = await memoryStore.getHousehold(unitId);
    const people = household.filter((person) => personIds.includes(person.id));
    if (!people.length || people.length !== new Set(personIds).size)
      return { ok: false, message: "Elige personas de tu vivienda." };
    if (!issuer || !signature || !certificateReady(issuer, signature))
      return { ok: false, message: "La administración aún no completa los datos del certificado." };
    const unit = store.units.find((candidate) => candidate.id === unitId);
    const issuedAt = new Date();
    const today = localDate(issuedAt, config.timeZone);
    const issuedToday = store.certificates.issued.filter(
      (certificate) =>
        certificate.unitId === unitId && localDate(new Date(certificate.issuedAt), config.timeZone) === today,
    );
    if (issuedToday.length >= MAX_CERTIFICATES_PER_DAY)
      return {
        ok: false,
        message: `Tu vivienda ya emitió ${MAX_CERTIFICATES_PER_DAY} certificados hoy, el máximo por día. Puedes volver a descargar los vigentes.`,
      };
    const certificate = {
      id: crypto.randomUUID(),
      folio: store.certificates.nextFolio++,
      code: crypto.randomUUID().replaceAll("-", ""),
      unitLabel: unit?.label ?? "",
      people: people.map((person) => ({ name: person.name, document: formatDocument(person) ?? null })),
      purpose: purpose?.trim() || null,
      requestedBy: requester.name,
      requesterId,
      unitId,
      issuedAt: issuedAt.toISOString(),
      expiresAt: new Date(issuedAt.getTime() + issuer.validityDays * 86_400_000).toISOString(),
    };
    store.certificates.issued.push(certificate);
    notifyPeople(
      peopleWithRole("admin"),
      {
        kind: "certificate-issued",
        certificateId: certificate.id,
        folio: certificate.folio,
        unitLabel: certificate.unitLabel,
      },
      requesterId,
    );
    return {
      ok: true,
      document: {
        ...issuedView(certificate),
        communityName: config.name,
        issuer: { ...issuer },
        signature: { ...signature },
        logo: logo && { ...logo },
      },
    };
  },

  async verifyResidenceCertificate(code) {
    const certificate = store.certificates.issued.find((candidate) => candidate.code === code.trim().toLowerCase());
    if (!certificate) return null;
    const { folio, unitLabel, people, issuedAt, expiresAt } = certificate;
    return { folio, communityName: config.name, unitLabel, names: people.map((p) => p.name), issuedAt, expiresAt };
  },

  // * Repite unit_residence_certificates(): de la vivienda, vigentes y con la sección encendida. ! La demo no guarda
  // * desde cuándo vive cada persona, así que no repite can_see_certificate().
  async getUnitCertificates(unitId) {
    if (!certificatePdfEnabled()) return [];
    const now = Date.now();
    return store.certificates.issued
      .filter((certificate) => certificate.unitId === unitId && Date.parse(certificate.expiresAt) > now)
      .toSorted((a, b) => b.folio - a.folio)
      .map(({ id, folio, unitLabel, people, purpose, issuedAt, expiresAt }) => ({
        id,
        folio,
        unitLabel,
        people,
        purpose,
        issuedAt,
        expiresAt,
      }));
  },

  // * Repite residence_certificate_document(): de su vivienda, vigente, sin folio nuevo ni aviso.
  async getCertificateDocument(certificateId, personId) {
    if (!certificatePdfEnabled()) return { ok: false, message: "El certificado en PDF está desactivado." };
    const certificate = store.certificates.issued.find((candidate) => candidate.id === certificateId);
    const person = store.people.find((candidate) => candidate.id === personId && candidate.active);
    if (!certificate || !person?.memberships.some((m) => m.unitId === certificate.unitId))
      return { ok: false, message: "Ese certificado no es de tu vivienda." };
    if (Date.parse(certificate.expiresAt) <= Date.now())
      return { ok: false, message: "Ese certificado ya venció: descarga uno nuevo." };
    const { issuer, signature, logo } = store.certificates;
    if (!issuer || !signature)
      return { ok: false, message: "La administración aún no completa los datos del certificado." };
    return {
      ok: true,
      document: {
        ...issuedView(certificate),
        communityName: config.name,
        issuer: { ...issuer },
        signature: { ...signature },
        logo: logo && { ...logo },
      },
    };
  },

  async getIssuedCertificates(limit) {
    return store.certificates.issued
      .toSorted((a, b) => b.folio - a.folio)
      .slice(0, limit)
      .map(issuedView);
  },

  async readConciergePrivacyNotice(version) {
    const shift = await demoShift();
    const concierge = shift && findConcierge(shift.conciergeId);
    if (!concierge) return { ok: false, message: "Tu turno se cerró. Identifícate de nuevo." };
    concierge.privacyNoticeRead = version;
    return { ok: true };
  },

  async getPrivacyReadSummary(version) {
    const people = store.people.filter((person) => person.active && person.role !== "concierge");
    const reads = await Promise.all(people.map((person) => this.getPrivacyNoticeRead(person.id)));
    const concierges = conciergeShiftEnabled()
      ? store.concierges.filter((c) => c.status === "approved" || c.status === "pending")
      : [];
    return {
      read: reads.filter((read) => read === version).length,
      total: people.length,
      concierges: {
        read: concierges.filter((c) => c.privacyNoticeRead === version).length,
        total: concierges.length,
      },
    };
  },

  async getIndicators(actor, now) {
    const data = demoIndicators({
      now,
      timeZone: activeSite.config.timeZone,
      unitIds: store.units.map((unit) => unit.id),
      categories: activeSite.config.maintenance.categories.map((category) => category.id),
      concierges: store.concierges
        .filter((concierge) => concierge.status !== "rejected")
        .map((concierge) => ({ id: concierge.id, name: conciergeName(concierge) })),
    });
    // * Las mismas reglas que la base: can_view_indicator(), indicator_snapshot() e indicator_units().
    const detail = can(actor, "indicators:detail");
    return {
      rows: data.rows.filter((row) => canViewIndicator(actor, row.metric)),
      snapshot: canViewSnapshot(actor) ? data.snapshot : [],
      units: detail ? data.units : [],
      detailFrom: detail ? data.detailFrom : {},
      concierges: detail ? data.concierges : [],
    };
  },

  // * Como indicator_mine(): la vivienda activa y lo propio. En demo.ts no hay fecha de llegada a la vivienda.
  async getMyIndicators(viewer, now) {
    const timeZone = activeSite.config.timeZone;
    const months = indicatorMonths(now, timeZone, 2);
    const rows: IndicatorMineRow[] = [];
    const add = (metric: IndicatorMineMetric, at: string, value = 1) => {
      const month = monthOf(at, timeZone);
      if (!months.includes(month)) return;
      const row = rows.find((item) => item.month === month && item.metric === metric);
      if (row) row.value += value;
      else rows.push({ month, metric, value });
    };
    if (viewer.unitId) {
      for (const entry of store.visitorEntries) if (entry.unitId === viewer.unitId) add("unit.visits", entry.enteredAt);
      for (const reservation of store.reservations) {
        if (reservation.unitId !== viewer.unitId || reservation.cancelledAt) continue;
        add("unit.reservations", reservation.startsAt);
        add(
          "unit.parking_minutes",
          reservation.startsAt,
          Math.round((Date.parse(reservation.endsAt) - Date.parse(reservation.startsAt)) / 60_000),
        );
      }
    }
    const parcelViewer = { id: viewer.personId, holderUnitIds: viewer.holderUnitIds };
    for (const parcel of store.parcels.parcels)
      if (isParcelOwner(parcel, parcelViewer)) add("own.parcels", parcel.receivedAt);
    for (const request of store.maintenance.requests)
      if (request.reporterId === viewer.personId) add("own.requests", request.createdAt);
    return rows.toSorted((a, b) => a.month.localeCompare(b.month) || a.metric.localeCompare(b.metric));
  },

  async getIndicatorFavorites(personId) {
    return [...(store.indicatorFavorites[personId] ?? [])];
  },

  // * Como set_indicator_favorite(): sin repetir y hasta el máximo.
  async setIndicatorFavorite(personId, key, favorite) {
    if (!isFavoriteKey(key)) return { ok: false, message: "Ese indicador no existe." };
    const current = store.indicatorFavorites[personId] ?? [];
    if (!favorite) {
      store.indicatorFavorites[personId] = current.filter((item) => item !== key);
      return { ok: true };
    }
    if (current.includes(key)) return { ok: true };
    if (current.length >= MAX_INDICATOR_FAVORITES) return { ok: false, message: FAVORITES_FULL_MESSAGE };
    store.indicatorFavorites[personId] = [...current, key];
    return { ok: true };
  },

  async getCloudUsage() {
    const size = (photos: Map<string, StoredPhoto>) =>
      [...photos.values()].reduce((total, photo) => total + photo.bytes.length + (photo.thumb?.bytes.length ?? 0), 0);
    // * En el modo demo no hay base: un tamaño de ejemplo, para ver el indicador.
    return {
      databaseBytes: 42_000_000,
      wallBytes: size(store.wall.photos),
      maintenanceBytes: size(store.maintenance.photos),
      petsBytes: size(store.pets.photos),
      parcelsBytes: size(store.parcels.photos),
      announcementsBytes:
        size(store.announcements.photos) +
        [...store.announcements.documents.values()].reduce((total, bytes) => total + bytes.length, 0),
      logbookBytes: size(store.logbook.photos),
    };
  },

  async findLastVisitor({ plate, rut, foreignId }) {
    return (
      store.visitorEntries
        .filter(
          (entry) =>
            !entry.unidentified &&
            ((plate && entry.plate === plate) ||
              (rut && entry.rut === rut) ||
              (foreignId && entry.foreignId === foreignId)),
        )
        .toSorted((a, b) => b.enteredAt.localeCompare(a.enteredAt))[0] ?? null
    );
  },

  async createVisitorOccupancy({ unitId, spotId, personId, startsAt, endsAt, countsTowardLimit }) {
    const taken = store.reservations.some(
      (r) => !r.cancelledAt && r.spotId === spotId && new Date(r.startsAt) < endsAt && startsAt < new Date(r.endsAt),
    );
    if (taken) return { ok: false, reason: "taken" };
    const id = crypto.randomUUID();
    store.reservations.push({
      id,
      spotId,
      unitId,
      residentId: personId,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      createdAt: startsAt.toISOString(),
      ...(countsTowardLimit ? {} : { countsTowardLimit: false }),
    });
    return { ok: true, reservationId: id };
  },

  async registerVisitorEntry(input, now) {
    const shift = await demoShift(now);
    // * Como use_visitor_pass(): un solo uso, salvo una empresa, que puede llegar en varios vehículos.
    const pass = input.visitorPassId ? store.visitorPasses.find((p) => p.id === input.visitorPassId) : undefined;
    if (input.visitorPassId && (!pass || pass.cancelledAt || (pass.usedAt && !pass.company)))
      throw new Error("Esa autorización no sirve para este ingreso.");
    const entry: VisitorEntry = {
      ...input,
      id: crypto.randomUUID(),
      enteredAt: now.toISOString(),
      ...(shift && { entryConciergeId: shift.conciergeId }),
    };
    store.visitorEntries.push(entry);
    if (pass) {
      pass.usedAt ??= entry.enteredAt;
      if (pass.skipCall && !entry.frequentVisitorId)
        notifyPeople([pass.authorizedBy], {
          kind: "pass-arrived",
          visitorName: passName(pass),
          unitLabel: unitLabelOf(entry.unitId) ?? entry.unitId,
        });
    }
    // * Como notify_frequent_arrived(): a los titulares de la casa.
    if (entry.frequentVisitorId)
      notifyPeople(
        store.people
          .filter(
            (person) =>
              person.active && person.memberships.some((m) => m.unitId === entry.unitId && isUnitHolder(m.relation)),
          )
          .map((person) => person.id),
        {
          kind: "frequent-arrived",
          visitorName: [entry.firstName, entry.lastName].filter(Boolean).join(" "),
          unitLabel: unitLabelOf(entry.unitId) ?? entry.unitId,
        },
      );
    return entry;
  },

  async registerVisitorExit(id, now) {
    const entry = store.visitorEntries.find((e) => e.id === id);
    if (!entry || entry.exitedAt) return null;
    entry.exitedAt = now.toISOString();
    const shift = await demoShift(now);
    if (shift) entry.exitConciergeId = shift.conciergeId;
    // * Solo la reserva en curso: una futura no se toca (la visita podría volver).
    const reservation = store.reservations.find((r) => r.id === entry.reservationId);
    const ongoing =
      reservation &&
      !reservation.cancelledAt &&
      new Date(reservation.startsAt) <= now &&
      new Date(reservation.endsAt) > now;
    if (ongoing) reservation.endsAt = now.toISOString();
    return { released: Boolean(ongoing) };
  },

  async extendVisitorStay(id, until, note, now) {
    const entry = store.visitorEntries.find((e) => e.id === id);
    const reservation = store.reservations.find((r) => r.id === entry?.reservationId);
    if (!entry || entry.exitedAt || !reservation || reservation.cancelledAt || until <= now) return "not-found";
    const start = new Date(reservation.startsAt);
    const taken = store.reservations.some(
      (r) =>
        r.id !== reservation.id &&
        !r.cancelledAt &&
        r.spotId === reservation.spotId &&
        overlaps(start, until, new Date(r.startsAt), new Date(r.endsAt)),
    );
    if (taken) return "taken";
    reservation.endsAt = until.toISOString();
    if (note) entry.notes = entry.notes ? `${entry.notes}\n${note}` : note;
    return "ok";
  },

  async getWallTags() {
    return store.wall.tags.toSorted((a, b) => a.name.localeCompare(b.name, config.locale));
  },

  async createWallTag(name) {
    store.wall.tags.push({ id: crypto.randomUUID(), name, active: true });
  },

  async updateWallTag(id, changes) {
    const tag = store.wall.tags.find((t) => t.id === id);
    if (tag) Object.assign(tag, changes);
  },

  async deleteWallTag(id) {
    store.wall.tags = store.wall.tags.filter((t) => t.id !== id);
    for (const post of store.wall.posts) if (post.tagId === id) post.tagId = undefined;
  },

  async getWallTagUsage() {
    const usage: Record<string, number> = {};
    for (const post of store.wall.posts) if (post.tagId) usage[post.tagId] = (usage[post.tagId] ?? 0) + 1;
    return usage;
  },

  async getWallPosts({ tagId, offset, limit, viewerId }) {
    const published = store.wall.posts
      .filter((post) => post.publishedAt && (tagId === undefined || post.tagId === tagId))
      .toSorted((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
    return {
      posts: published.slice(offset, offset + limit).map((post) => withActivity(post, viewerId)),
      total: published.length,
    };
  },

  async getWallPost(postId, viewerId) {
    const post = store.wall.posts.find((p) => p.id === postId && p.publishedAt);
    return post ? withActivity(post, viewerId) : null;
  },

  async createWallPost(input, writer, notify = true) {
    const id = crypto.randomUUID();
    store.wall.posts.push({ ...input, id, author: writer.author, photos: [], notify });
    return id;
  },

  async addWallPhoto(postId, photo) {
    const post = store.wall.posts.find((p) => p.id === postId);
    if (!post) throw new Error("La publicación no existe.");
    const id = crypto.randomUUID();
    store.wall.photos.set(id, { postId, ...storedPhoto(photo) });
    post.photos.push({ id, width: photo.width, height: photo.height, sortOrder: photo.sortOrder });
    post.photos.sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async updateWallPost(postId, input) {
    const post = store.wall.posts.find((p) => p.id === postId);
    if (!post) throw new Error("La publicación no existe.");
    Object.assign(post, { title: input.title, body: input.body, tagId: input.tagId });
  },

  async publishWallPost(postId) {
    const post = store.wall.posts.find((p) => p.id === postId);
    if (!post || post.publishedAt) return;
    post.publishedAt = new Date().toISOString();
    // * Como notify_wall_post(): a todos, salvo quien publica, quien silenció el muro y la caseta si no ve el muro.
    const booth = store.enabledToggles.includes("conciergeWall");
    if (post.notify !== false)
      notifyPeople(
        store.people
          .filter((p) => p.active && !store.wallMuted.includes(p.id) && (booth || p.role !== "concierge"))
          .map((p) => p.id),
        { kind: "wall-post", postId, title: post.title, authorName: post.author.name },
        post.author.id,
      );
  },

  async getWallPostAuthorId(postId) {
    return store.wall.posts.find((p) => p.id === postId)?.author.id ?? null;
  },

  async getWallCommentAuthorId(commentId) {
    return store.wall.comments.find((c) => c.id === commentId)?.author.id ?? null;
  },

  async deleteWallPost(postId) {
    store.wall.posts = store.wall.posts.filter((p) => p.id !== postId);
    store.wall.comments = store.wall.comments.filter((c) => c.postId !== postId);
    for (const [id, photo] of store.wall.photos) if (photo.postId === postId) store.wall.photos.delete(id);
    for (const key of store.wall.likes) if (key.startsWith(`${postId}:`)) store.wall.likes.delete(key);
  },

  async deleteWallPhotos(photoIds) {
    for (const photoId of photoIds) {
      const photo = store.wall.photos.get(photoId);
      if (!photo) continue;
      store.wall.photos.delete(photoId);
      const post = store.wall.posts.find((p) => p.id === photo.postId);
      if (post) post.photos = post.photos.filter((p) => p.id !== photoId);
    }
  },

  async reorderWallPhotos(postId, photoIds) {
    const post = store.wall.posts.find((p) => p.id === postId);
    if (!post) throw new Error("La publicación no existe.");
    post.photos = photoIds.map((id, sortOrder) => {
      const photo = post.photos.find((p) => p.id === id);
      if (!photo) throw new Error("La foto no es de esta publicación.");
      return { ...photo, sortOrder };
    });
  },

  async getWallPhoto(photoId, thumb) {
    const photo = store.wall.photos.get(photoId);
    return photo ? photoVersion(photo, thumb) : null;
  },

  async setWallLike(postId, personId, liked) {
    if (liked && store.blocked.includes(personId)) throw new Error(BLOCKED_MESSAGE);
    const key = `${postId}:${personId}`;
    if (liked) store.wall.likes.add(key);
    else store.wall.likes.delete(key);
  },

  async addWallComment(postId, body, writer) {
    if (store.blocked.includes(writer.author.id)) throw new Error(BLOCKED_MESSAGE);
    store.wall.comments.push({
      id: crypto.randomUUID(),
      postId,
      author: writer.author,
      body,
      createdAt: new Date().toISOString(),
    });
  },

  async deleteWallComment(commentId) {
    store.wall.comments = store.wall.comments.filter((c) => c.id !== commentId);
  },

  async getUpcomingEvents() {
    return store.wall.upcoming.toSorted((a, b) => a.startsAt.localeCompare(b.startsAt));
  },

  async createUpcomingEvent(input) {
    store.wall.upcoming.push({ ...input, id: crypto.randomUUID() });
  },

  async deleteUpcomingEvent(id) {
    store.wall.upcoming = store.wall.upcoming.filter((e) => e.id !== id);
  },

  /** Copia para que quien lee no cambie el almacenamiento sin querer. */
  async getCommunityDirectory() {
    return structuredClone(await loadDirectory());
  },

  async saveDirectoryGroup(id, input) {
    const directory = await loadDirectory();
    if (id === null) {
      directory.groups.push({ id: crypto.randomUUID(), ...input, contacts: [] });
      return { ok: true };
    }
    const group = directory.groups.find((g) => g.id === id);
    if (!group) return missing;
    Object.assign(group, { title: input.title, email: input.email, phone: input.phone });
    return { ok: true };
  },

  async deleteDirectoryGroup(id) {
    const directory = await loadDirectory();
    directory.groups = directory.groups.filter((g) => g.id !== id);
    return { ok: true };
  },

  async saveDirectoryContact(groupId, id, input) {
    const group = (await loadDirectory()).groups.find((g) => g.id === groupId);
    if (!group) return missing;
    // * Como reject_committee_contacts() en la base: los integrantes del comité salen de Vecinos.
    if (group.key === COMMITTEE_GROUP_KEY)
      return { ok: false, message: "Los integrantes del comité salen de Vecinos: asígnales el perfil Comité." };
    if (id === null) {
      group.contacts.push({ id: crypto.randomUUID(), ...input });
      return { ok: true };
    }
    const index = group.contacts.findIndex((c) => c.id === id);
    if (index < 0) return missing;
    group.contacts[index] = { id, ...input };
    return { ok: true };
  },

  async deleteDirectoryContact(id) {
    for (const group of (await loadDirectory()).groups) group.contacts = group.contacts.filter((c) => c.id !== id);
    return { ok: true };
  },

  async saveDirectoryLink(id, input) {
    const directory = await loadDirectory();
    if (id === null) {
      directory.links.push({ id: crypto.randomUUID(), ...input });
      return { ok: true };
    }
    const index = directory.links.findIndex((l) => l.id === id);
    if (index < 0) return missing;
    directory.links[index] = { id, ...input };
    return { ok: true };
  },

  async deleteDirectoryLink(id) {
    const directory = await loadDirectory();
    directory.links = directory.links.filter((l) => l.id !== id);
    return { ok: true };
  },

  async saveDirectoryNote(id, input) {
    const directory = await loadDirectory();
    if (id === null) {
      directory.notes.push({ id: crypto.randomUUID(), ...input });
      return { ok: true };
    }
    const index = directory.notes.findIndex((n) => n.id === id);
    if (index < 0) return missing;
    directory.notes[index] = { id, ...input };
    return { ok: true };
  },

  async deleteDirectoryNote(id) {
    const directory = await loadDirectory();
    directory.notes = directory.notes.filter((n) => n.id !== id);
    return { ok: true };
  },

  async saveBankAccount(input) {
    (await loadDirectory()).bankAccount = { ...input };
    return { ok: true };
  },

  async updateDirectoryGroupPhone(id, phone) {
    const group = (await loadDirectory()).groups.find((g) => g.id === id);
    if (!group) return missing;
    group.phone = phone;
    return { ok: true };
  },

  async updateDirectoryContactBasics(id, input) {
    const contact = (await loadDirectory()).groups.flatMap((g) => g.contacts).find((c) => c.id === id);
    if (!contact) return missing;
    Object.assign(contact, { role: input.role, unitLabel: input.unitLabel, phone: input.phone });
    return { ok: true };
  },

  async moveDirectoryContact(id, offset) {
    const group = (await loadDirectory()).groups.find((g) => g.contacts.some((c) => c.id === id));
    if (!group) return missing;
    const from = group.contacts.findIndex((c) => c.id === id);
    const to = from + offset;
    if (to < 0 || to >= group.contacts.length) return { ok: true };
    [group.contacts[from], group.contacts[to]] = [group.contacts[to], group.contacts[from]];
    return { ok: true };
  },

  async updateDirectoryNoteText(id, text) {
    const note = (await loadDirectory()).notes.find((n) => n.id === id);
    if (!note) return missing;
    note.text = text;
    return { ok: true };
  },

  async getToggleState() {
    return { disabled: store.disabledToggles, enabled: store.enabledToggles, plan: store.planToggles };
  },

  async setToggleEnabled(key, enabled) {
    // * Como en la base: las que parten apagadas se guardan en la lista de encendidas.
    const list = isOptInToggle(key) ? "enabledToggles" : "disabledToggles";
    const add = isOptInToggle(key) ? enabled : !enabled;
    store[list] = add ? [...new Set([...store[list], key])] : store[list].filter((k) => k !== key);
  },

  async setPlanToggle(key, included) {
    const others = store.planToggles.filter((k) => k !== key);
    store.planToggles = included ? [...others, key] : others;
    // * Como guard_community_plan() en la base: lo que se quita queda apagado, también si se vuelve a contratar.
    if (!included) await this.setToggleEnabled(key, false);
  },

  // * El panel "Demo" da el perfil del comité a cualquier vecino: vale como responsable, salvo un integrante de
  // * verdad al que la administración se lo quitó.
  async isCommitteeResponsible(personId) {
    const person = store.people.find((p) => p.id === personId);
    return person?.role === "committee" ? Boolean(person.committeeResponsible) : true;
  },

  async setCommitteePosition(personId, position) {
    const person = store.people.find((p) => p.id === personId && p.role === "committee");
    if (!person) return { ok: false, message: "Esa persona no es del comité." };
    person.committeePosition = position ?? undefined;
    return { ok: true };
  },

  // * Como committee_directory() en la base: nombre corto, sin los bloqueados y el celular solo si lo permitió.
  async getCommitteeMembers() {
    return store.people
      .filter((p) => p.role === "committee" && p.active && !store.blocked.includes(p.id))
      .toSorted((a, b) => a.name.localeCompare(b.name, "es"))
      .map((p) => ({
        personId: p.id,
        name: shortName(p.name),
        position: p.committeePosition,
        form: p.committeeForm,
        unitLabel:
          p.memberships
            .flatMap((m) => store.units.find((unit) => unit.id === m.unitId)?.label ?? [])
            .toSorted()
            .join(", ") || undefined,
        phone: p.directoryPhone ? p.phone : undefined,
      }));
  },

  async setCommitteeResponsible(personId, responsible) {
    const person = store.people.find((p) => p.id === personId && p.role === "committee");
    if (!person) return { ok: false, message: "Esa persona no es del comité." };
    // * Como notify_committee_responsible() en la base.
    if (responsible && !person.committeeResponsible) notifyPeople([person.id], { kind: "committee-responsible" });
    if (!responsible) dropCommitteeNotice(person.id);
    person.committeeResponsible = responsible;
    return { ok: true };
  },

  async setCommitteeEmail(email) {
    const directory = await loadDirectory();
    const group = directory.groups.find((g) => g.key === COMMITTEE_GROUP_KEY);
    if (group) group.email = email ?? undefined;
    else if (email)
      directory.groups.unshift({
        id: crypto.randomUUID(),
        key: COMMITTEE_GROUP_KEY,
        title: "Comité",
        email,
        contacts: [],
      });
    return { ok: true };
  },

  async getNotifications(personId) {
    return store.notifications
      .filter((n) => n.personId === personId)
      .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(publicNotification);
  },

  async markNotificationRead(id, personId) {
    const notification = store.notifications.find((n) => n.id === id && n.personId === personId);
    if (!notification) return null;
    notification.readAt ??= new Date().toISOString();
    return publicNotification(notification);
  },

  async markAllNotificationsRead(personId) {
    const now = new Date().toISOString();
    const unread = store.notifications.filter((n) => n.personId === personId && !n.readAt);
    for (const notification of unread) notification.readAt = now;
    return unread.length;
  },

  // * Sin avisos al celular en el modo demo: pushKeys() no los ofrece.
  async savePushDevice() {
    throw new Error("El modo demo no envía avisos al celular.");
  },

  async hasPushDevice() {
    return false;
  },

  async deletePushDevice() {},

  async getAnnouncements(viewer) {
    return store.announcements.items
      .filter((item) => item.publishedAt && canViewAnnouncement(item, viewer))
      .toSorted((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))
      .map((item) => withRead(item, viewer.personId));
  },

  async getAnnouncement(id, viewer) {
    const item = findAnnouncement(id);
    return item?.publishedAt && canViewAnnouncement(item, viewer) ? withRead(item, viewer.personId) : null;
  },

  async getAnnouncementAuthorId(id) {
    return findAnnouncement(id)?.authorId ?? null;
  },

  async createAnnouncement(input, author) {
    const id = crypto.randomUUID();
    const shift = author.role === "concierge" ? await memoryStore.getConciergeShift() : null;
    store.announcements.items.push({
      ...input,
      id,
      authorRole: author.role,
      authorId: author.id,
      conciergeId: shift?.conciergeId,
      photos: [],
    });
    return { ok: true, id };
  },

  async addAnnouncementPhoto(id, photo) {
    const item = findAnnouncement(id);
    if (!item) return announcementGone;
    const photoId = crypto.randomUUID();
    const added: AnnouncementPhoto = {
      id: photoId,
      width: photo.width,
      height: photo.height,
      sortOrder: photo.sortOrder,
    };
    store.announcements.photos.set(photoId, { announcementId: id, ...storedPhoto(photo) });
    item.photos = [...item.photos, added].toSorted((a, b) => a.sortOrder - b.sortOrder);
    return { ok: true };
  },

  async setAnnouncementDocument(id, { name, bytes }) {
    const item = findAnnouncement(id);
    if (!item) return announcementGone;
    store.announcements.documents.set(id, bytes);
    item.document = { name, bytes: bytes.length };
    return { ok: true };
  },

  async publishAnnouncement(id) {
    const item = findAnnouncement(id);
    if (!item) return announcementGone;
    if (item.publishedAt) return { ok: true };
    item.publishedAt = new Date().toISOString();
    // * Como publish_announcement(): a todos o, si es para casas elegidas, a ellas y a la administración.
    notifyPeople(
      store.people
        .filter(
          (person) =>
            person.active &&
            (item.unitIds.length === 0 ||
              person.role === "admin" ||
              person.memberships.some((membership) => item.unitIds.includes(membership.unitId))),
        )
        .map((person) => person.id),
      {
        kind: item.push ? "announcement-alert" : "announcement",
        announcementId: id,
        title: item.title,
        type: item.kind,
      },
      item.authorId,
    );
    return { ok: true };
  },

  async updateAnnouncement(id, input) {
    const item = findAnnouncement(id);
    if (!item) return announcementGone;
    Object.assign(item, {
      eventOn: undefined,
      fromTime: undefined,
      toTime: undefined,
      ...input,
      editedAt: new Date().toISOString(),
    });
    for (const notice of store.notifications.filter(isNoticeOf(id))) Object.assign(notice, { title: input.title });
    return { ok: true };
  },

  async resolveAnnouncement(id, resolved) {
    const item = findAnnouncement(id);
    if (!item) return announcementGone;
    item.resolvedAt = resolved ? (item.resolvedAt ?? new Date().toISOString()) : undefined;
    for (const notice of store.notifications.filter(isNoticeOf(id)))
      Object.assign(notice, { resolved: resolved || undefined });
    return { ok: true };
  },

  async deleteAnnouncement(id) {
    if (!findAnnouncement(id)) return announcementGone;
    const { items, photos, documents, reads } = store.announcements;
    store.announcements.items = items.filter((item) => item.id !== id);
    store.announcements.reads = reads.filter((read) => read.announcementId !== id);
    for (const [photoId, photo] of photos) if (photo.announcementId === id) photos.delete(photoId);
    documents.delete(id);
    const ofThis = isNoticeOf(id);
    store.notifications = store.notifications.filter((notification) => !ofThis(notification));
    return { ok: true };
  },

  async getAnnouncementPhoto(photoId, thumb) {
    const photo = store.announcements.photos.get(photoId);
    return photo ? photoVersion(photo, thumb) : null;
  },

  async getAnnouncementDocument(id) {
    const bytes = store.announcements.documents.get(id);
    const name = findAnnouncement(id)?.document?.name;
    return bytes && name ? { bytes, name } : null;
  },

  async markAnnouncementRead(id, personId) {
    if (!findAnnouncement(id)?.publishedAt) return;
    const readAt = new Date().toISOString();
    const { reads } = store.announcements;
    if (!reads.some((read) => read.announcementId === id && read.personId === personId))
      reads.push({ announcementId: id, personId, readAt });
    const ofThis = isNoticeOf(id);
    for (const notification of store.notifications)
      if (ofThis(notification) && notification.personId === personId) notification.readAt ??= readAt;
  },

  async getAnnouncementReadCounts(ids) {
    const counts: Record<string, { read: number; total: number }> = {};
    for (const id of ids) {
      const item = findAnnouncement(id);
      if (!item) continue;
      const homes = (people: Person[]) =>
        new Set(
          people
            .flatMap((person) => person.memberships.map((membership) => membership.unitId))
            .filter((unitId) => item.unitIds.length === 0 || item.unitIds.includes(unitId)),
        ).size;
      const active = store.people.filter((person) => person.active);
      const readers = store.announcements.reads.filter((read) => read.announcementId === id);
      counts[id] = {
        read: homes(active.filter((person) => readers.some((read) => read.personId === person.id))),
        total: homes(active),
      };
    }
    return counts;
  },

  async getAnnouncementTemplates() {
    return store.announcements.templates.toSorted((a, b) => a.title.localeCompare(b.title, config.locale));
  },

  async saveAnnouncementTemplate(input, id) {
    const { templates } = store.announcements;
    const sameTitle = (template: AnnouncementTemplate) =>
      template.id !== id &&
      template.title.toLocaleLowerCase(config.locale) === input.title.toLocaleLowerCase(config.locale);
    if (templates.some(sameTitle)) return { ok: false, message: duplicateMessages.announcementTemplate };
    if (!id) {
      templates.push({ ...input, id: crypto.randomUUID() });
      return { ok: true };
    }
    const template = templates.find((t) => t.id === id);
    if (!template) return { ok: false, message: "El aviso rápido ya no existe." };
    Object.assign(template, input);
    return { ok: true };
  },

  async getLogbookEntries({ from, to }) {
    return store.logbook.entries
      .filter((entry) => entry.occurredAt >= from && entry.occurredAt < to)
      .toSorted(byNewest)
      .map((entry) => structuredClone(entry));
  },

  async getOpenLogbookComplaints() {
    return store.logbook.entries
      .filter((entry) => entry.status === "open")
      .toSorted((a, b) => a.occurredAt.localeCompare(b.occurredAt))
      .map((entry) => structuredClone(entry));
  },

  async getLogbookEntry(id) {
    const entry = findLogbookEntry(id);
    return entry ? structuredClone(entry) : null;
  },

  async addLogbookEntry(input, author) {
    const id = crypto.randomUUID();
    const shift = await memoryStore.getConciergeShift();
    const complaint = input.kind === "complaint";
    store.logbook.entries.push({
      ...input,
      id,
      unitId: complaint ? input.unitId : null,
      status: complaint ? "open" : null,
      response: null,
      respondedAt: null,
      responderRole: null,
      authorId: author.id,
      authorRole: author.role,
      conciergeId: shift?.conciergeId ?? null,
      createdAt: new Date().toISOString(),
      editedAt: null,
      versions: [],
      photos: [],
    });
    // * Como add_logbook_entry(): un reclamo avisa a quienes lo responden.
    if (complaint)
      notifyPeople(
        logbookReaders(),
        {
          kind: "logbook-complaint",
          entryId: id,
          activity: input.activity,
          unitLabel: unitLabelOf(input.unitId ?? undefined),
        },
        author.id,
      );
    return { ok: true, id };
  },

  async addLogbookPhoto(id, photo) {
    const entry = findLogbookEntry(id);
    if (!entry) return logbookGone;
    if (entry.photos.some((item) => item.sortOrder === photo.sortOrder))
      return { ok: false, message: "La foto no llegó bien. Inténtalo de nuevo." };
    const photoId = crypto.randomUUID();
    store.logbook.photos.set(photoId, { entryId: id, ...storedPhoto(photo) });
    entry.photos = [
      ...entry.photos,
      { id: photoId, width: photo.width, height: photo.height, sortOrder: photo.sortOrder },
    ].toSorted((a, b) => a.sortOrder - b.sortOrder);
    return { ok: true };
  },

  async correctLogbookEntry(id, input) {
    const entry = findLogbookEntry(id);
    if (!entry) return logbookGone;
    const unitId = entry.kind === "complaint" ? input.unitId : null;
    if (entry.activity === input.activity && entry.notes === input.notes && entry.unitId === unitId)
      return { ok: true };
    entry.versions.push({
      activity: entry.activity,
      notes: entry.notes,
      unitId: entry.unitId,
      replacedAt: new Date().toISOString(),
    });
    Object.assign(entry, { activity: input.activity, notes: input.notes, unitId, editedAt: new Date().toISOString() });
    return { ok: true };
  },

  async answerLogbookComplaint(id, { response, close }, responder) {
    const entry = findLogbookEntry(id);
    if (!entry || entry.kind !== "complaint") return { ok: false, message: "El reclamo ya no existe." };
    if (response) {
      Object.assign(entry, { response, respondedAt: new Date().toISOString(), responderRole: responder.role });
    }
    entry.status = close ? "closed" : "open";
    // * Como answer_logbook_complaint(): cerrado, el aviso de la campana ya no espera nada.
    if (close)
      store.notifications = store.notifications.filter(
        (notification) => !(notification.kind === "logbook-complaint" && notification.entryId === id),
      );
    return { ok: true };
  },

  async getLogbookPhoto(photoId, thumb) {
    const photo = store.logbook.photos.get(photoId);
    return photo ? photoVersion(photo, thumb) : null;
  },

  async getLogbookPhrases() {
    return store.logbook.phrases.toSorted((a, b) => a.text.localeCompare(b.text, config.locale));
  },

  async saveLogbookPhrase({ text, notes }, id) {
    const { phrases } = store.logbook;
    const lower = text.toLocaleLowerCase(config.locale);
    if (phrases.some((phrase) => phrase.id !== id && phrase.text.toLocaleLowerCase(config.locale) === lower))
      return { ok: false, message: duplicateMessages.logbookPhrase };
    if (!id) {
      phrases.push({ id: crypto.randomUUID(), text, notes });
      return { ok: true };
    }
    const phrase = phrases.find((item) => item.id === id);
    if (!phrase) return { ok: false, message: "La frase rápida ya no existe." };
    phrase.text = text;
    phrase.notes = notes;
    return { ok: true };
  },

  async deleteLogbookPhrase(id) {
    const { phrases } = store.logbook;
    if (!phrases.some((phrase) => phrase.id === id)) return { ok: false, message: "La frase rápida ya no existe." };
    store.logbook.phrases = phrases.filter((phrase) => phrase.id !== id);
    return { ok: true };
  },

  async deleteAnnouncementTemplate(id) {
    const { templates } = store.announcements;
    if (!templates.some((t) => t.id === id)) return { ok: false, message: "El aviso rápido ya no existe." };
    store.announcements.templates = templates.filter((t) => t.id !== id);
    return { ok: true };
  },

  async getAnnouncementReaders(id) {
    return store.announcements.reads
      .filter((read) => read.announcementId === id)
      .toSorted((a, b) => b.readAt.localeCompare(a.readAt))
      .flatMap((read) => {
        const person = store.people.find((p) => p.id === read.personId);
        if (!person) return [];
        const homes = person.memberships.map((membership) => unitLabelOf(membership.unitId)).filter(Boolean);
        return [{ name: person.name, unitLabel: homes.join(", ") || null, readAt: read.readAt }];
      });
  },

  async getPets({ unitId }) {
    return store.pets.pets.filter((pet) => pet.active && (unitId === undefined || pet.unitId === unitId));
  },

  async getPet(id) {
    return store.pets.pets.find((pet) => pet.id === id) ?? null;
  },

  async getLostPets() {
    return store.pets.pets
      .filter((pet) => pet.active && pet.lostAt)
      .toSorted((a, b) => (b.lostAt ?? "").localeCompare(a.lostAt ?? ""));
  },

  async createPet(unitId, input) {
    const id = crypto.randomUUID();
    store.pets.pets.push({ ...input, id, unitId, photos: [], active: true, createdAt: new Date().toISOString() });
    return { ok: true, id };
  },

  async updatePet(id, input) {
    const pet = store.pets.pets.find((p) => p.id === id);
    if (!pet) return { ok: false, message: "La mascota ya no existe." };
    // * Lo opcional que se borró del formulario queda vacío (en la base, null).
    Object.assign(pet, {
      speciesOther: undefined,
      sex: undefined,
      size: undefined,
      color: undefined,
      breed: undefined,
      birthMonth: undefined,
      nationalRegistry: undefined,
      chip: undefined,
      lastVaccineOn: undefined,
      ...input,
    });
    return { ok: true };
  },

  async addPetPhoto(petId, photo) {
    const pet = store.pets.pets.find((p) => p.id === petId);
    if (!pet) return { ok: false, message: "La mascota ya no existe." };
    if (pet.photos.some((p) => p.sortOrder === photo.sortOrder))
      return { ok: false, message: "La foto no llegó bien." };
    const id = crypto.randomUUID();
    store.pets.photos.set(id, { petId, ...storedPhoto(photo) });
    pet.photos = [...pet.photos, { id, width: photo.width, height: photo.height, sortOrder: photo.sortOrder }].toSorted(
      (a, b) => a.sortOrder - b.sortOrder,
    );
    return { ok: true };
  },

  async deletePetPhoto(petId, photoId) {
    const pet = store.pets.pets.find((p) => p.id === petId);
    if (!pet || !pet.photos.some((photo) => photo.id === photoId))
      return { ok: false, message: "La foto ya no existe." };
    pet.photos = pet.photos.filter((photo) => photo.id !== photoId);
    store.pets.photos.delete(photoId);
    return { ok: true };
  },

  async getPetPhoto(photoId, thumb) {
    const photo = store.pets.photos.get(photoId);
    return photo ? photoVersion(photo, thumb) : null;
  },

  // * Como el trigger track_pet_deactivation: dada de baja, deja de estar perdida.
  async setPetActive(id, active) {
    const pet = store.pets.pets.find((p) => p.id === id);
    if (!pet) return { ok: false, message: "La mascota ya no existe." };
    pet.active = active;
    if (!active && pet.lostAt) {
      Object.assign(pet, lostCleared);
      resolveLostPetNotices(pet.id, "inactive");
    }
    return { ok: true };
  },

  // * Como report_lost_pet() y notify_pet_lost(): el contacto es quien la reporta si vive ahí; avisa a todos.
  async reportLostPet(id, note, reporter) {
    const pet = store.pets.pets.find((p) => p.id === id);
    if (!pet || !pet.active) return { ok: false, message: "La mascota no existe o fue dada de baja." };
    const wasLost = Boolean(pet.lostAt);
    Object.assign(pet, {
      lostAt: pet.lostAt ?? new Date().toISOString(),
      lostNote: note,
      lostContactName: reporter.livesThere ? shortName(reporter.name) : undefined,
      lostContactPhone: reporter.livesThere ? reporter.phone : undefined,
    });
    if (!wasLost)
      notifyPeople(
        store.people.filter((p) => p.active && !store.pets.muted.includes(p.id)).map((p) => p.id),
        { kind: "pet-lost", petId: pet.id, name: pet.name, species: pet.species, unitLabel: unitLabelOf(pet.unitId) },
        reporter.personId,
      );
    return { ok: true };
  },

  // * Como mark_pet_found() y notify_pet_found(): cierra los avisos de perdida y avisa a todos que apareció.
  async markPetFound(id, finderId) {
    const pet = store.pets.pets.find((p) => p.id === id);
    if (!pet) return { ok: false, message: "La mascota ya no existe." };
    if (!pet.lostAt) return { ok: true };
    Object.assign(pet, lostCleared);
    resolveLostPetNotices(pet.id, "found");
    notifyPeople(
      store.people.filter((p) => p.active && !store.pets.muted.includes(p.id)).map((p) => p.id),
      { kind: "pet-found", petId: pet.id, name: pet.name, species: pet.species, unitLabel: unitLabelOf(pet.unitId) },
      finderId,
    );
    return { ok: true };
  },

  async getPetNotifications(personId) {
    return !store.pets.muted.includes(personId);
  },

  async setPetNotifications(personId, enabled) {
    store.pets.muted = store.pets.muted.filter((id) => id !== personId);
    if (!enabled) store.pets.muted.push(personId);
    return { ok: true };
  },

  async getParcels({ viewer, own, status, from, to }) {
    return structuredClone(
      store.parcels.parcels
        .filter(
          (parcel) =>
            (own ? isParcelOwner(parcel, viewer) : canViewParcel(parcel, viewer)) &&
            (!status || parcel.status === status) &&
            (!from || new Date(parcel.receivedAt) >= from) &&
            (!to || new Date(parcel.receivedAt) < to),
        )
        .toSorted((a, b) => b.receivedAt.localeCompare(a.receivedAt)),
    );
  },

  async getParcel(id, viewer) {
    const parcel = findParcel(id);
    return parcel && canViewParcel(parcel, viewer) ? structuredClone(parcel) : null;
  },

  async registerParcel(input, expectedId) {
    const recipient = recipientFields(input);
    if (!recipient) return { ok: false, message: "El destinatario no vive en esa casa." };
    const [actor, shift] = [await demoActor(), await demoShift()];
    // * El anuncio que cumple; el de una que no se debía recibir sigue vigente.
    const expected = store.parcels.expected.find(
      (item) =>
        item.id === expectedId &&
        item.unitId === input.unitId &&
        item.personId === input.recipientId &&
        item.instruction !== "reject",
    );
    const parcel: Parcel = {
      ...input,
      ...recipient,
      important: input.letter || expected?.instruction === "important",
      id: crypto.randomUUID(),
      status: "pending",
      receivedAt: new Date().toISOString(),
      receivedConciergeId: shift?.conciergeId,
    };
    store.parcels.parcels.push(parcel);
    store.parcels.expected = store.parcels.expected.filter((item) => item !== expected);
    notifyPeople(parcelRecipientIds(parcel), { kind: "parcel-arrived", ...parcelNotice(parcel) }, actor?.id);
    return { ok: true, id: parcel.id };
  },

  async setParcelPhoto(id, photo) {
    const { parcel, error } = pendingParcel(id);
    if (error) return error;
    store.parcels.photos.set(id, storedPhoto(photo));
    parcel.photo = { width: photo.width, height: photo.height };
    return { ok: true };
  },

  async getParcelPhoto(id, viewer, thumb) {
    const parcel = findParcel(id);
    const photo = store.parcels.photos.get(id);
    return parcel && photo && canViewParcel(parcel, viewer) ? photoVersion(photo, thumb) : null;
  },

  // * Como correct_parcel(): quien ya no es destinatario deja de ver el enlace y al correcto le llega su aviso.
  async correctParcel(id, recipient) {
    const { parcel, error } = pendingParcel(id);
    if (error) return error;
    const fields = recipientFields(recipient);
    if (!fields) return { ok: false, message: "El destinatario no vive en esa casa." };
    const before = parcelRecipientIds(parcel);
    Object.assign(parcel, { ...fields, unitId: recipient.unitId, notMineAt: undefined });
    const after = parcelRecipientIds(parcel);
    if (before.length !== after.length || before.some((personId) => !after.includes(personId)))
      parcel.authorized = undefined;
    for (const notification of store.notifications)
      if (
        (notification.kind === "parcel-arrived" || notification.kind === "parcel-reminder") &&
        notification.parcelId === id &&
        !after.includes(notification.personId)
      )
        notification.resolved = "not-yours";
    notifyPeople(
      after.filter((personId) => !before.includes(personId)),
      { kind: "parcel-arrived", ...parcelNotice(parcel) },
      (await demoActor())?.id,
    );
    return { ok: true };
  },

  async rejectParcel(id) {
    const { parcel, error } = pendingParcel(id);
    if (error) return error;
    if (parcel.notMineAt) return { ok: true };
    Object.assign(parcel, { notMineAt: new Date().toISOString(), authorized: undefined });
    notifyPeople(peopleWithRole("concierge"), {
      kind: "parcel-not-mine",
      parcelId: id,
      recipientName: parcel.recipientName,
      unitLabel: unitLabelOf(parcel.unitId) ?? "",
    });
    return { ok: true };
  },

  async authorizeParcel(id, authorized) {
    const { parcel, error } = pendingParcel(id);
    if (error) return error;
    if (parcel.notMineAt) return { ok: false, message: "La conserjería está revisando para quién es esta encomienda." };
    parcel.authorized = authorized ?? undefined;
    return { ok: true };
  },

  async deliverParcel(id, personId) {
    const { parcel, error } = pendingParcel(id);
    if (error) return error;
    if (parcel.notMineAt) return { ok: false, message: "Revisa el destinatario antes de entregarla." };
    const person = parcelPickups(parcel, store.people).find((p) => p.id === personId);
    const name = personId ? person?.name : parcel.authorized?.name;
    if (!name) return { ok: false, message: "Esa persona no puede retirarla." };
    const [actor, shift] = [await demoActor(), await demoShift()];
    Object.assign(parcel, {
      status: "delivered",
      deliveredAt: new Date().toISOString(),
      deliveredToId: person?.id,
      deliveredToName: name,
      deliveredConciergeId: shift?.conciergeId,
    });
    dropParcelReminders(id);
    notifyPeople(
      parcelRecipientIds(parcel).filter((recipientId) => recipientId !== personId),
      { kind: "parcel-picked-up", ...parcelNotice(parcel), pickedUpBy: pickupName({ name }) },
      actor?.id,
    );
    return { ok: true };
  },

  async noteParcelDelivery(id, note) {
    const parcel = findParcel(id);
    if (parcel?.status !== "delivered") return parcelGone;
    parcel.deliveryNote = note;
    return { ok: true };
  },

  async closeParcel(id, reason, note) {
    const { parcel, error } = pendingParcel(id);
    if (error) return error;
    Object.assign(parcel, {
      status: "closed",
      closedAt: new Date().toISOString(),
      closeReason: reason,
      closeNote: note,
    });
    dropParcelReminders(id);
    if (!parcel.notMineAt)
      notifyPeople(
        parcelRecipientIds(parcel),
        { kind: "parcel-closed", ...parcelNotice(parcel), reason, note: note ?? null },
        (await demoActor())?.id,
      );
    return { ok: true };
  },

  async getExpectedParcels({ personId }) {
    return structuredClone(store.parcels.expected.filter((item) => !personId || item.personId === personId));
  },

  async addExpectedParcel(input, personId) {
    store.parcels.expected.push({ ...input, id: crypto.randomUUID(), personId });
    return { ok: true };
  },

  async deleteExpectedParcel(id, personId) {
    store.parcels.expected = store.parcels.expected.filter((item) => item.id !== id || item.personId !== personId);
    return { ok: true };
  },

  // * Como refuse_expected_parcel(): solo con el anuncio de quien la espera.
  async refuseExpectedParcel(id) {
    const expected = store.parcels.expected.find((item) => item.id === id && item.instruction === "reject");
    const person = store.people.find((p) => p.id === expected?.personId);
    if (!expected || !person) return { ok: false, message: "La indicación ya no existe." };
    const [actor, shift] = [await demoActor(), await demoShift()];
    const now = new Date().toISOString();
    const parcel: Parcel = {
      id: crypto.randomUUID(),
      unitId: expected.unitId,
      recipientId: person.id,
      recipientName: person.name,
      forHolders: false,
      packages: 1,
      courier: expected.courier,
      courierOther: expected.courierOther,
      description: expected.note,
      fragile: false,
      refrigerated: false,
      letter: false,
      important: false,
      status: "closed",
      receivedAt: now,
      receivedConciergeId: shift?.conciergeId,
      closedAt: now,
      closeReason: "refused",
    };
    store.parcels.expected = store.parcels.expected.filter((item) => item !== expected);
    store.parcels.parcels.push(parcel);
    notifyPeople(
      [person.id],
      { kind: "parcel-refused", ...parcelNotice(parcel), note: expected.note ?? null },
      actor?.id,
    );
    return { ok: true };
  },

  async getParcelSettings() {
    return { ...store.parcels.settings };
  },

  async setParcelSettings(settings) {
    store.parcels.settings = { ...settings };
    return { ok: true };
  },

  async getDowntime() {
    const current = currentDowntime();
    if (!current) return null;
    // * Sin la clave del enlace, como public_downtime().
    const { id, startsAt, endsAt, noticeDays, reason } = current;
    return { id, startsAt, endsAt, noticeDays, reason };
  },

  async getDowntimeAccessKey() {
    return (await demoSuperadmin()) ? (currentDowntime()?.accessKey ?? null) : null;
  },

  async isDowntimeKeyValid(key) {
    return currentDowntime()?.accessKey === key;
  },

  async scheduleDowntime(input) {
    if (!(await demoSuperadmin())) return downtimeNotAllowed;
    const actor = await demoActor();
    if (currentDowntime()) return { ok: false, message: "Ya hay una mantención programada o en curso." };
    if (new Date(input.startsAt) <= new Date())
      return { ok: false, message: "La mantención debe empezar más adelante." };
    const downtime = { id: crypto.randomUUID(), ...input, accessKey: newAccessKey() };
    store.downtimes.push(downtime);
    // * Como schedule_downtime(): a todos menos al super administrador.
    notifyPeople(
      store.people.filter((person) => person.active && person.role !== "superadmin").map((person) => person.id),
      {
        kind: "downtime-scheduled",
        downtimeId: downtime.id,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        reason: input.reason,
      },
      actor?.id,
    );
    return { ok: true };
  },

  async startDowntime(reason) {
    if (!(await demoSuperadmin())) return downtimeNotAllowed;
    const now = new Date();
    const current = currentDowntime();
    if (current && new Date(current.startsAt) <= now)
      return { ok: false, message: "El modo mantención ya está encendido." };
    if (current) {
      const left = current.endsAt ? new Date(current.endsAt).getTime() - now.getTime() : 0;
      current.startsAt = now.toISOString();
      current.reason = reason ?? current.reason;
      if (left < 60_000 || left > 24 * 3_600_000) current.endsAt = null;
      return { ok: true };
    }
    store.downtimes.push({
      id: crypto.randomUUID(),
      startsAt: now.toISOString(),
      endsAt: null,
      noticeDays: 0,
      reason,
      accessKey: newAccessKey(),
    });
    return { ok: true };
  },

  async endDowntime() {
    if (!(await demoSuperadmin())) return downtimeNotAllowed;
    const now = new Date();
    const current = currentDowntime();
    if (!current || new Date(current.startsAt) > now)
      return { ok: false, message: "El modo mantención no está encendido." };
    current.endsAt = now.toISOString();
    return { ok: true };
  },

  async cancelDowntime() {
    if (!(await demoSuperadmin())) return downtimeNotAllowed;
    const current = currentDowntime();
    if (!current || new Date(current.startsAt) <= new Date())
      return { ok: false, message: "No hay una mantención programada por cancelar." };
    store.downtimes = store.downtimes.filter((item) => item !== current);
    store.notifications = store.notifications.filter(
      (notification) =>
        !(
          (notification.kind === "downtime-scheduled" || notification.kind === "downtime-reminder") &&
          notification.downtimeId === current.id
        ),
    );
    return { ok: true };
  },

  async getWallNotifications(personId) {
    return !store.wallMuted.includes(personId);
  },

  async setWallNotifications(personId, enabled) {
    store.wallMuted = store.wallMuted.filter((id) => id !== personId);
    if (!enabled) store.wallMuted.push(personId);
    return { ok: true };
  },
  async getConciergeRoster() {
    if (!conciergeShiftEnabled()) return [];
    const now = await demoNow();
    return store.concierges
      .filter((c) => c.status === "approved" || c.status === "pending")
      .map((c) => ({
        id: c.id,
        name: conciergeName(c),
        pending: c.status === "pending",
        hasPin: Boolean(c.pin),
        lockedUntil: c.lockedUntil && new Date(c.lockedUntil) > now ? c.lockedUntil : null,
        hasPasskey: Boolean(c.passkey),
        privacyNoticeRead: c.privacyNoticeRead ?? null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
  },

  async getConciergeShift() {
    const shift = await demoShift();
    const concierge = shift && findConcierge(shift.conciergeId);
    if (!shift || !concierge) return null;
    return {
      id: shift.id,
      conciergeId: concierge.id,
      name: conciergeName(concierge),
      pending: concierge.status === "pending",
      endsAt: shift.endsAt,
      privacyNoticeRead: concierge.privacyNoticeRead ?? null,
    };
  },

  async startConciergeShift(conciergeId, pin) {
    const concierge = findConcierge(conciergeId);
    if (!concierge || (concierge.status !== "approved" && concierge.status !== "pending"))
      return { ok: false, message: "Ese conserje ya no está en la lista." };
    const lengthError = pinLengthError(pin);
    if (lengthError) return lengthError;
    const now = new Date();
    if (!concierge.pin) concierge.pin = pin;
    else if (concierge.lockedUntil && new Date(concierge.lockedUntil) > now)
      return {
        ok: false,
        message: "PIN bloqueado por intentos fallidos. Espera unos minutos o pide que lo restablezcan.",
      };
    else if (concierge.pin !== pin) {
      concierge.failedAttempts += 1;
      if (concierge.failedAttempts >= 5) {
        concierge.failedAttempts = 0;
        concierge.lockedUntil = new Date(now.getTime() + 15 * 60_000).toISOString();
      }
      return { ok: false, message: "PIN incorrecto." };
    }
    concierge.failedAttempts = 0;
    concierge.lockedUntil = null;
    return openShift(concierge);
  },

  async registerConciergeReplacement(input, pin) {
    const lengthError = pinLengthError(pin);
    if (lengthError) return lengthError;
    const existing = store.concierges.find((c) => c.rut === input.rut);
    if (existing)
      return {
        ok: false,
        message:
          existing.status === "approved" || existing.status === "pending"
            ? "Ya estás registrado: elige tu nombre en la lista."
            : "Tu registro está dado de baja: pide a la administración que te reactive.",
      };
    const concierge: StoredConcierge = {
      ...input,
      id: crypto.randomUUID(),
      status: "pending",
      pin,
      failedAttempts: 0,
      lockedUntil: null,
      createdAt: new Date().toISOString(),
    };
    store.concierges.push(concierge);
    const committee = store.enabledToggles.includes("conciergeCommitteeManage")
      ? store.people.filter((p) => p.role === "committee" && p.active && p.committeeResponsible).map((p) => p.id)
      : [];
    notifyPeople([...peopleWithRole("admin"), ...committee], {
      kind: "concierge-pending",
      name: conciergeName(concierge),
    });
    return openShift(concierge);
  },

  async endConciergeShift() {
    const shift = await demoShift();
    if (shift) shift.endedAt = new Date().toISOString();
  },

  async getConciergeNames() {
    return Object.fromEntries(store.concierges.map((c) => [c.id, conciergeName(c)]));
  },

  async getConcierges() {
    const now = await demoNow();
    // * Como list_concierges(): nunca el PIN, solo si lo tiene.
    return store.concierges.map((c): Concierge => ({
      id: c.id,
      rut: c.rut,
      firstName: c.firstName,
      lastName: c.lastName,
      status: c.status,
      hasPin: Boolean(c.pin),
      lockedUntil: c.lockedUntil && new Date(c.lockedUntil) > now ? c.lockedUntil : null,
      createdAt: c.createdAt,
      hasPasskey: Boolean(c.passkey),
    }));
  },

  async createConcierge(input) {
    if (store.concierges.some((c) => c.rut === input.rut)) return { ok: false, message: duplicateMessages.concierge };
    store.concierges.push({
      ...input,
      id: crypto.randomUUID(),
      status: "approved",
      failedAttempts: 0,
      lockedUntil: null,
      createdAt: new Date().toISOString(),
    });
    return { ok: true };
  },

  async updateConcierge(id, input) {
    const concierge = findConcierge(id);
    if (!concierge) return conciergeGone;
    if (store.concierges.some((c) => c.id !== id && c.rut === input.rut))
      return { ok: false, message: duplicateMessages.concierge };
    Object.assign(concierge, input);
    return { ok: true };
  },

  async reviewConcierge(id, approve) {
    const concierge = findConcierge(id);
    if (!concierge || concierge.status !== "pending") return { ok: false, message: "Ese reemplazo ya fue revisado." };
    concierge.status = approve ? "approved" : "rejected";
    if (!approve) closeShiftsOf(id);
    return { ok: true };
  },

  async setConciergeActive(id, active) {
    const concierge = findConcierge(id);
    if (!concierge) return conciergeGone;
    concierge.status = active ? "approved" : "inactive";
    if (!active) closeShiftsOf(id);
    return { ok: true };
  },

  async resetConciergePin(id) {
    const concierge = findConcierge(id);
    if (!concierge) return conciergeGone;
    concierge.pin = undefined;
    concierge.failedAttempts = 0;
    concierge.lockedUntil = null;
    return { ok: true };
  },

  async getConciergeSettings() {
    return { ...store.conciergeSettings, shiftTimes: [...store.conciergeSettings.shiftTimes] };
  },

  async setConciergeSettings(settings) {
    // * Como la base: otro largo deja inválidos los PIN que había, así que se borran.
    if (settings.pinLength !== store.conciergeSettings.pinLength)
      for (const concierge of store.concierges) concierge.pin = undefined;
    store.conciergeSettings = { ...settings, shiftTimes: [...settings.shiftTimes] };
    return { ok: true };
  },

  async getBoothTerm() {
    return store.boothTerm;
  },

  async setBoothTerm(term) {
    store.boothTerm = term;
    return { ok: true };
  },

  async getUnidentifiedConciergeActions() {
    // * En el modo demo no hay auditoría de la cuenta de conserjería.
    return 0;
  },

  async createConciergePasskeyRequest(conciergeId, purpose) {
    if (!conciergeFingerprintEnabled()) return { ok: false, message: "La huella está apagada: usa tu PIN." };
    const concierge = findConcierge(conciergeId);
    if (!concierge || (concierge.status !== "approved" && concierge.status !== "pending"))
      return { ok: false, message: "Ese conserje ya no está en la lista." };
    if (purpose === "register" && (await demoShift())?.conciergeId !== conciergeId)
      return { ok: false, message: "Identifícate con tu PIN antes de registrar tu huella." };
    if (purpose === "verify" && !concierge.passkey)
      return { ok: false, message: "Aún no registras tu huella: usa tu PIN." };
    const now = await demoNow();
    // * Un QR a la vez por conserje (en la base, por cuenta de la caseta; el modo demo no distingue cuentas).
    store.conciergePasskeyRequests = store.conciergePasskeyRequests.filter(
      (r) => r.completedAt || r.conciergeId !== conciergeId,
    );
    const request: StoredPasskeyRequest = {
      id: crypto.randomUUID(),
      conciergeId,
      purpose,
      challenge: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url"),
      expiresAt: new Date(now.getTime() + PASSKEY_REQUEST_MS).toISOString(),
    };
    store.conciergePasskeyRequests.push(request);
    return { ok: true, id: request.id, expiresAt: request.expiresAt };
  },

  async getConciergePasskeyRequestStatus(id) {
    const request = store.conciergePasskeyRequests.find((r) => r.id === id);
    const concierge = request && findConcierge(request.conciergeId);
    if (!request || !concierge) return { status: "expired" };
    if (request.completedAt)
      return {
        status: "done",
        purpose: request.purpose,
        shiftId: request.shiftId ?? null,
        conciergeId: concierge.id,
        name: conciergeName(concierge),
      };
    return { status: new Date(request.expiresAt) > (await demoNow()) ? "pending" : "expired" };
  },

  async removeConciergePasskey(conciergeId) {
    const concierge = findConcierge(conciergeId);
    if (!concierge) return conciergeGone;
    if (!concierge.passkey) return { ok: false, message: "Ese conserje ya no tiene huella." };
    concierge.passkey = undefined;
    return { ok: true };
  },
};

/**
 * Tareas del sistema en el modo demo: la huella del conserje funciona de verdad. No hay archivos que limpiar (las fotos
 * viven con su ficha) ni avisos al celular.
 */
export const memorySystem: SystemTasks = {
  files: { remove: async () => ({ ok: true }) },
  getExpiredMaintenancePhotos: async () => [],
  forgetMaintenancePhotos: async () => 0,
  getOrphanPhotoFiles: async () => [],
  getPushDeliveries: async () => [],
  forgetPushDevices: async () => {},

  async getConciergePasskeyRequest(id) {
    const request = store.conciergePasskeyRequests.find((r) => r.id === id);
    const concierge = request && findConcierge(request.conciergeId);
    if (!request || !concierge) return null;
    const open = openPasskeyRequest(id, request.purpose);
    return {
      id,
      purpose: request.purpose,
      challenge: request.challenge,
      conciergeId: concierge.id,
      firstName: concierge.firstName,
      name: conciergeName(concierge),
      status: request.completedAt ? "done" : open.ok ? "pending" : "expired",
      credential: concierge.passkey ?? null,
    };
  },

  async completeConciergePasskeyRegistration(id, credential) {
    const open = openPasskeyRequest(id, "register");
    if (!open.ok) return open;
    if (store.concierges.some((c) => c.id !== open.concierge.id && c.passkey?.id === credential.id))
      return { ok: false, message: "Esa huella ya está registrada para otro conserje." };
    open.concierge.passkey = { ...credential };
    open.request.completedAt = new Date().toISOString();
    return { ok: true };
  },

  async completeConciergePasskeyVerification(id, credentialId, signCount) {
    const open = openPasskeyRequest(id, "verify");
    if (!open.ok) return open;
    const { passkey } = open.concierge;
    if (!passkey || passkey.id !== credentialId)
      return { ok: false, message: "Esa huella no es la registrada para este conserje." };
    passkey.signCount = Math.max(passkey.signCount, signCount);
    const shift = openShift(open.concierge);
    if (!shift.ok) return shift;
    open.request.completedAt = new Date().toISOString();
    open.request.shiftId = shift.shiftId;
    return { ok: true };
  },
};

const missing: ChangeResult = { ok: false, message: "Ya no existe. Recarga la página." };

/**
 * ! El directorio real (nombres, teléfonos, cuenta bancaria) no se versiona: para verlo en
 * ! desarrollo se lee de `private/<SITE_ID>/directory.json` (ignorado por git) si existe; si no
 * ! (CI, la demo publicada) o con `DEMO_FICTITIOUS_DIRECTORY=true` (los E2E, que esperan el ficticio
 * ! también en un equipo con el archivo), el ficticio de `demo.ts`. Se copia una vez para poder
 * ! editarlo, y como en la base, el `id` de cada grupo del archivo pasa a ser su clave y cada
 * ! contacto recibe un id.
 */
async function loadDirectory(): Promise<CommunityDirectory> {
  if (store.directory) return store.directory;
  let file: DirectoryFile = demo.directory;
  if (process.env.DEMO_FICTITIOUS_DIRECTORY !== "true") {
    try {
      file = JSON.parse(
        await readFile(join(process.cwd(), "private", activeSiteId, "directory.json"), "utf8"),
      ) as DirectoryFile;
    } catch {
      // * Sin archivo privado: el directorio ficticio.
    }
  }
  store.directory = {
    ...structuredClone(file),
    groups: file.groups.map((group) => ({
      ...structuredClone(group),
      key: group.id,
      contacts: group.contacts.map((contact) => ({ id: crypto.randomUUID(), ...contact })),
    })),
  };
  return store.directory;
}

/** Modo demo: residente de una vivienda (hay uno por vivienda). */
export function demoResidentByUnit(unitId: string): Resident | undefined {
  return demo.residents.find((resident) => resident.unitId === unitId);
}

/** Modo demo: usuario de personal (sin vivienda) con ese perfil. */
export function demoStaffMember(role: Resident["role"]): Resident | undefined {
  return demo.residents.find((resident) => resident.role === role && !resident.unitId);
}

export function demoDefaultResident(): Resident {
  return demo.residents[0];
}

/** Solo para tests: vacía el almacenamiento en memoria. */
export function resetMemoryStore() {
  store.reservations = [];
  store.visitorEntries = [];
  store.frequentVisitors = [];
  store.visitorPasses = [];
  store.workPermits = [];
  store.frequentVisitorLimit = DEFAULT_FREQUENT_LIMIT;
  store.retention = defaultRetention();
  store.privacy = emptyPrivacy();
  store.certificates = emptyCertificates();
  store.wall = emptyWall();
  store.disabledToggles = [];
  store.enabledToggles = [];
  store.directory = undefined;
  store.people = demoPeople();
  store.vehicles = demoVehicles();
  store.maintenance = emptyMaintenance();
  store.parcels = demoParcels();
  store.announcements = demoAnnouncements();
  store.logbook = demoLogbook();
  store.notifications = demoNotifications();
  store.wallMuted = [];
  store.concierges = demoConcierges();
  store.conciergeShifts = [];
  store.conciergePasskeyRequests = [];
  store.conciergeSettings = { ...DEFAULT_CONCIERGE_SETTINGS };
}
