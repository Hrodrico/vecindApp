import type { CommitteeForm, FeatureKey } from "./site";
/**
 * Contratos de los datos de la comunidad. Hoy vienen de un almacenamiento en memoria (modo demo);
 * mañana de la base de datos, sin cambiar estos tipos.
 */

export type ImageAsset = {
  /** Ruta en /public o URL absoluta (configurar remotePatterns si es remota). */
  src: string;
  alt: string;
  /** Vista previa mínima (data URL) que se muestra difuminada mientras carga la foto. */
  blurDataURL?: string;
  /**
   * Servir tal cual, sin el optimizador de Next: para fotos privadas (muro) que se leen con la sesión
   * del usuario y ya vienen comprimidas.
   */
  unoptimized?: boolean;
  /** Versión chica (miniatura) para las tiras de miniaturas y las grillas; sin ella se usa `src`. */
  thumbSrc?: string;
};

/** Vivienda del condominio. Los límites (ej: reservas) se cuentan por vivienda, no por persona. */
export type Unit = {
  id: string;
  /** Nombre visible, ej: "Casa 12". */
  label: string;
  /** Da a la calle (casa exterior); sin marcar, es interior y da al pasaje del condominio. */
  exterior?: boolean;
  /** Marcada como arrendada, aunque esté vacía entre un arrendatario y otro: el dueño no vive ahí. */
  rented?: boolean;
};

/**
 * Perfil de un usuario. De menor a mayor alcance:
 * - resident: vecino.
 * - committee: comité (super usuario) de la comunidad.
 * - concierge: conserjería; ve las reservas de estacionamiento de todos (quién, qué casa, hasta cuándo).
 * - admin: administración del condominio.
 * - superadmin: quien mantiene la app; ve y puede hacer todo.
 * Qué puede hacer cada uno vive en lib/roles.ts.
 */
export type ResidentRole = "resident" | "committee" | "events" | "concierge" | "admin" | "superadmin";

export type Resident = {
  id: string;
  name: string;
  email: string;
  /**
   * Vivienda donde vive. Vecinos y comité siempre tienen una; conserjería y administración
   * no (no viven en el condominio). Sin vivienda no se puede reservar.
   */
  unitId?: string;
  role: ResidentRole;
  /**
   * Relación con su vivienda activa (en la sesión) o con su vivienda (datos demo; por defecto, propietario).
   * Decide, por ejemplo, quién pide visitas frecuentes.
   */
  relation?: UnitRelation;
  /**
   * Bloqueada por el super administrador (en la sesión): vale como vecina en los permisos y no comenta, no da me
   * gusta ni apoya solicitudes. Sigue usando lo de su vivienda.
   */
  blocked?: boolean;
  /**
   * Dueño (o su cónyuge) solo de casas arrendadas (en la sesión): no vive en el condominio. Ve lo de toda la
   * comunidad, sin nada de la casa, y un vecino tampoco participa (`mutedMessage()`).
   */
  absentOwner?: boolean;
  /** Integrante del comité a quien la administración marcó como responsable (datos demo y sesión). */
  committeeResponsible?: boolean;
  /** Cargo en el comité (datos demo): id de `config.committee.positions`. */
  committeePosition?: string;
  /** Versión del aviso de privacidad que leyó (en la sesión); sin ella, la app se lo muestra al entrar. */
  privacyNoticeRead?: string | null;
  /**
   * Permisos del comité que le valen (en la sesión): los interruptores encendidos, solo si es responsable. Sin esto,
   * el comité usa la app como vecino (`can()`).
   */
  committeeGrants?: readonly FeatureKey[];
};

export type ParkingReservation = {
  id: string;
  spotId: string;
  unitId: string;
  /** Quién la hizo (puede haber varios residentes por vivienda). */
  residentId: string;
  /** ISO 8601 en UTC. */
  startsAt: string;
  /** ISO 8601 en UTC. */
  endsAt: string;
  createdAt: string;
  /** Si se canceló antes de empezar. Una reserva en curso que se libera solo adelanta su `endsAt`. */
  cancelledAt?: string;
  /**
   * false: no cuenta para el límite de reservas vigentes de la vivienda (la ocupación de un servicio
   * que conserjería registra sin reserva). Sin valor, cuenta.
   */
  countsTowardLimit?: boolean;
  /** Es un horario de un permiso por obra: se termina con el permiso y todos los suyos cuentan como una reserva. */
  permitId?: string;
};

/**
 * Horario ocupado de un estacionamiento, sin vivienda ni persona: lo que el vecino puede saber de
 * las reservas de otros (privacidad). En la base de datos sale de `parking_busy_slots()`.
 */
export type BusySlot = Pick<ParkingReservation, "spotId" | "startsAt" | "endsAt">;

/**
 * Visita particular, maestro/empresa (construcción, aire acondicionado, mudanza), repartidor (comida,
 * paquetes) o transporte (Uber, taxi: deja o recoge a alguien).
 */
export type VisitorKind = "visit" | "contractor" | "delivery" | "ride";

/** Dónde deja el vehículo: estacionamiento de visitas, el de la vivienda, afuera o sin vehículo. */
export type VisitorParking = "visitor_spot" | "unit_parking" | "street" | "none";

/** Lo que conserjería anota al registrar un ingreso. */
export type VisitorEntryInput = {
  unitId: string;
  kind: VisitorKind;
  /**
   * Registro rápido de un repartidor o un transporte cuando hay apuro: sin nombre ni documento, pero
   * con patente o `description`. Si después hay un problema, no se puede saber quién entró.
   */
  unidentified?: true;
  /** Nombre y apellido: siempre, salvo `unidentified`. */
  firstName?: string;
  lastName?: string;
  /**
   * RUT chileno sin puntos y con guion (ej: "12345678-5", ver `normalizeRut`), o `foreignId` si es
   * extranjera sin RUT: siempre uno de los dos, salvo `unidentified`.
   */
  rut?: string;
  /** Pasaporte o documento de una persona extranjera (ej: "AAB123456"). */
  foreignId?: string;
  phone?: string;
  /** Sin espacios ni guiones, en mayúsculas. Falta solo si viene sin vehículo. */
  plate?: string;
  parking: VisitorParking;
  /** Solo con `parking: "visitor_spot"`. */
  spotId?: string;
  /** Cómo reconocerlo si entra sin identificar (ej: "Rappi, bicicleta roja"). */
  description?: string;
  /** Empresa de un servicio (`kind: "contractor"`), si viene de una. */
  company?: string;
};

/**
 * Ingreso de una visita al condominio. Datos de personas externas: los ve el personal y la vivienda
 * a la que vienen, y se borran pasado el plazo de retención (12 meses por defecto).
 */
export type VisitorEntry = VisitorEntryInput & {
  id: string;
  /** Reserva que ocupa: se libera al registrar la salida si está en curso. */
  reservationId?: string;
  /** ISO 8601 en UTC. */
  enteredAt: string;
  exitedAt?: string;
  /** Notas de conserjería, una por línea (ej: "Mayordoma autoriza 2 h más"). */
  notes?: string;
  /** Visita frecuente aprobada de esa vivienda: conserjería no la anunció. */
  frequentVisitorId?: string;
  /** Autorización previa de la vivienda que usó al entrar (acceso previo). */
  visitorPassId?: string;
  /** Conserje de turno que registró el ingreso y la salida (solo lo ven la gestión y conserjería). */
  entryConciergeId?: string;
  exitConciergeId?: string;
};

/**
 * Estado de una visita frecuente (mismos valores que `frequent_visitor_status` en la base): la piden
 * en la vivienda (`pending`), la administración la aprueba o rechaza, y se da de baja (`removed`).
 */
export type FrequentVisitorStatus = "pending" | "approved" | "rejected" | "removed";

/** Relación con la vivienda, opcional (mismos valores que `frequent_visitor_relation`). */
export type FrequentVisitorRelation = "family" | "household_worker" | "friend" | "other";

/** Patente de una visita frecuente; una nueva espera el visto bueno de la administración. */
export type FrequentVisitorPlate = { id: string; plate: string; approved: boolean };

/** Lo que se pide al agregar una visita frecuente (ya validado y normalizado). */
export type FrequentVisitorInput = {
  unitId: string;
  firstName: string;
  lastName: string;
  /** RUT sin puntos y con guion, o `foreignId` si es extranjera: siempre uno de los dos. */
  rut?: string;
  foreignId?: string;
  relation?: FrequentVisitorRelation;
  /** Sin espacios ni guiones, en mayúsculas. */
  plates: string[];
};

/**
 * Visita frecuente (el "libro rojo" de conserjería): entra a la vivienda sin que la anuncien. La ven la
 * vivienda y la administración; conserjería, solo las aprobadas.
 */
export type FrequentVisitor = Omit<FrequentVisitorInput, "plates"> & {
  id: string;
  status: FrequentVisitorStatus;
  plates: FrequentVisitorPlate[];
  /** Persona de la vivienda que la pidió; sin valor, la cargó la administración. */
  requestedBy?: string;
  /** ISO 8601 en UTC. */
  createdAt: string;
  reviewedAt?: string;
  /** Lo que la administración le dijo al aprobar o rechazar. */
  reviewNote?: string;
};

/** Día y noche, o solo de 8:00 a 20:00. */
export type WorkPermitSchedule = "all-day" | "daytime";

/** Permiso por obra, ya validado: un residente usa un estacionamiento de visitas mientras hay obras en su casa. */
export type WorkPermitInput = {
  unitId: string;
  spotId: string;
  /** Sin separadores, en mayúsculas. */
  plate: string;
  /** En qué consiste la obra. */
  description: string;
  /** "AAAA-MM-DD" en la zona del condominio, ambos incluidos. */
  startsOn: string;
  endsOn: string;
  schedule: WorkPermitSchedule;
};

/** Ocupa su estacionamiento con reservas (`permitId`). Lo ven la vivienda y el personal. */
export type WorkPermit = WorkPermitInput & {
  id: string;
  /** ISO 8601 en UTC: lo terminó la vivienda o, con un motivo, lo anuló la administración. */
  closedAt?: string;
  closeReason?: string;
};

/** Lo que la vivienda autoriza por adelantado (ya validado y normalizado). Los datos son los del conductor. */
export type VisitorPassInput = {
  unitId: string;
  /**
   * Empresa que hace un trabajo en la casa; los datos son los del encargado. Sin valor, es una visita. Va sin QR, la
   * caseta siempre llama y sirve todo el día (puede llegar en varios vehículos).
   */
  company?: string;
  /** Día en que sirve, "AAAA-MM-DD" en la zona del condominio. */
  visitOn: string;
  firstName: string;
  lastName: string;
  /** RUT sin puntos y con guion, o `foreignId` si es extranjera: siempre uno de los dos. */
  rut?: string;
  foreignId?: string;
  /** Sin separadores, en mayúsculas. Sin valor, no viene en vehículo (o, si es una empresa, no se sabe cuál). */
  plate?: string;
  /** Los demás vehículos de la empresa. */
  extraPlates?: string[];
  phone?: string;
  /** La caseta no llama a la casa: quien autoriza asume el riesgo (ej: un cumpleaños). */
  skipCall: boolean;
};

/**
 * Acceso previo: visita autorizada por un titular, con un QR de un solo uso que le completa el formulario a la
 * caseta. El QR lleva solo el `id`. La ven los titulares de la vivienda y el personal.
 */
export type VisitorPass = VisitorPassInput & {
  id: string;
  /** Quién la autorizó: a quien llama la caseta. Sin valor, esa persona ya no está en el condominio. */
  authorizedBy?: string;
  /** ISO 8601 en UTC. */
  usedAt?: string;
  cancelledAt?: string;
};

/** Autor de una publicación o comentario del muro: se muestra con su perfil y su vivienda. */
export type WallAuthor = {
  id: string;
  name: string;
  role: ResidentRole;
  unitLabel?: string;
};

/** Etiqueta del muro (Navidad, Fiestas Patrias, Avisos…), definida por el comité. */
export type WallTag = { id: string; name: string; active: boolean };

/** `sortOrder`: posición en la publicación; puede tener huecos si se quitaron fotos. */
export type WallPhoto = { id: string; width: number; height: number; sortOrder: number };

export type WallComment = {
  id: string;
  postId: string;
  author: WallAuthor;
  body: string;
  /** ISO 8601 en UTC. */
  createdAt: string;
};

export type WallPost = {
  id: string;
  author: WallAuthor;
  title: string;
  body: string;
  tagId?: string;
  /** ISO 8601 en UTC. Sin valor: borrador (se están subiendo sus fotos). */
  publishedAt?: string;
  photos: WallPhoto[];
  likeCount: number;
  likedByMe: boolean;
  comments: WallComment[];
};

/** Aviso del próximo evento en el inicio. Solo informativo: la inscripción se hace fuera de la app. */
export type UpcomingEvent = {
  id: string;
  title: string;
  /** ISO 8601 en UTC. */
  startsAt: string;
  location?: string;
  /** Formulario o grupo de WhatsApp del evento (https). */
  linkUrl?: string;
  note?: string;
};

/** Persona que inició sesión y las viviendas a las que pertenece (puede tener varias o ninguna). */
export type Member = { resident: Resident; units: (Unit & { relation?: UnitRelation })[] };

/** Persona de contacto de la comunidad (comité, administración, mayordomía). */
export type Contact = {
  id: string;
  name: string;
  /** Cargo, ej: "Presidenta" o "Tesorero". */
  role?: string;
  /** Vivienda, si vive en el condominio (ej: "Casa 33"). */
  unitLabel?: string;
  /** Teléfono tal como se muestra, ej: "9 1234 5678" (o "+58 412 1234567" si es extranjero). */
  phone?: string;
  email?: string;
};

/** Grupo del directorio, ej: Comité, Administración, Conserjería. */
export type ContactGroup = {
  id: string;
  /** Clave estable del grupo, ej: "committee" (el del comité recibe la copia de las solicitudes). */
  key?: string;
  title: string;
  /** Contacto del grupo como tal (ej: correo del comité o teléfono de conserjería). */
  email?: string;
  phone?: string;
  contacts: Contact[];
  /** Sus contactos salen de Vecinos (el grupo del comité): no se escriben a mano en el directorio. */
  fromPeople?: boolean;
};

/** Cuenta para transferir gastos comunes y otros pagos a la comunidad. */
export type BankAccount = {
  holder: string;
  /** RUT del titular. */
  taxId: string;
  bank: string;
  accountType: string;
  accountNumber: string;
};

/** Enlace a un documento o formulario externo (reglamento, censos, encuestas). */
export type CommunityLink = {
  id: string;
  label: string;
  url: string;
  description?: string;
};

/** Información práctica, ej: cómo pedir un certificado de residencia. */
export type CommunityNote = {
  id: string;
  title: string;
  text: string;
};

/** Directorio de la comunidad: contactos, cuenta para pagos, enlaces e información útil. */
export type CommunityDirectory = {
  groups: ContactGroup[];
  bankAccount?: BankAccount;
  links: CommunityLink[];
  notes: CommunityNote[];
};

/**
 * Directorio como se escribe a mano (`private/<id>/directory.json` y `demo.ts`): el `id` de cada grupo
 * es su clave (ej: "committee") y los contactos no llevan id (la base o el modo demo se lo asignan).
 */
export type DirectoryFile = Omit<CommunityDirectory, "groups"> & {
  groups: (Omit<ContactGroup, "key" | "contacts"> & { contacts: Omit<Contact, "id">[] })[];
};

/** Datos de un contacto que edita la administración (ya validados y normalizados). */
export type ContactInput = Omit<Contact, "id">;

/** Lo que el comité puede cambiar de un contacto (con "El comité edita el directorio"). */
export type ContactBasicsInput = Pick<Contact, "role" | "unitLabel" | "phone">;

/** Datos de un grupo que edita la administración. */
export type ContactGroupInput = Pick<ContactGroup, "title" | "email" | "phone">;

/** Enlace o información útil, sin su id. */
export type CommunityLinkInput = Omit<CommunityLink, "id">;
export type CommunityNoteInput = Omit<CommunityNote, "id">;

/** Relación de una persona con su vivienda (mismos valores que `unit_relation` en la base). */
export type UnitRelation = "owner" | "owner_spouse" | "tenant" | "other";

/** Vínculo de una persona con una vivienda. */
export type Membership = {
  unitId: string;
  relation: UnitRelation;
  /** Desde cuándo ve lo de la casa (`living_since`): cuando llegó su hogar. Sin él, todo; "infinity", nada aún. */
  livingSince?: string;
};

/**
 * Persona del condominio con todos sus datos, para la mantención de vecinos (administración y super
 * administrador). `active: false` = dada de baja: no ingresa, pero se conserva su historial.
 */
export type Person = {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  rut?: string;
  /** Pasaporte o documento si es extranjera sin RUT (nunca ambos). */
  foreignId?: string;
  role: ResidentRole;
  active: boolean;
  memberships: Membership[];
  /** Del comité: le valen los permisos que encendió la administración. */
  committeeResponsible?: boolean;
  /** Cargo en el comité: id de `config.committee.positions` (lo elige la administración). */
  committeePosition?: string;
  /** Cómo aparece su cargo, en masculino o femenino (lo elige la persona en Mi Perfil; sin elegir, el neutro). */
  committeeForm?: CommitteeForm;
  /** Si es del comité, su celular sale en el directorio (lo decide la persona en Mi Perfil). */
  directoryPhone?: boolean;
};

/** Integrante del comité para el directorio: nombre corto, cargo, viviendas y el celular solo si lo permitió. */
export type CommitteeMember = {
  personId: string;
  name: string;
  position?: string;
  form?: CommitteeForm;
  unitLabel?: string;
  phone?: string;
};

/** Lo que cada integrante del comité decide sobre cómo sale en el directorio (Mi Perfil). */
export type OwnDirectorySettings = { showPhone: boolean; position?: string; form?: CommitteeForm };

/** Ingreso seguro de una persona: si activó la app de códigos y cuántas passkeys registró. */
export type SecureLogin = { totp: boolean; passkeys: number };

/** Cuántas personas del condominio usan la app de códigos y cuántas tienen passkey. */
export type SecureLoginUsage = { totp: number; passkeys: number };

/** Persona activa de una vivienda, con su documento (ej: para el certificado de residencia). */
export type HouseholdMember = Pick<Person, "id" | "name" | "rut" | "foreignId">;

/** Datos editables de una persona (ya validados y normalizados). */
export type PersonInput = Pick<Person, "name" | "email" | "phone" | "rut" | "foreignId" | "role">;

/** Patente registrada de una vivienda, sin guion y en mayúsculas ("BBCC12"). */
export type Vehicle = { id: string; unitId: string; plate: string };

/**
 * Carga inicial de un condominio (`private/<id>/residents.json`, `npm run db:residents`): viviendas
 * y personas con sus viviendas y patentes. Los datos vienen como en la planilla: el script valida
 * y normaliza RUT, correo, teléfono y patentes, y avisa lo que descarta.
 */
export type ResidentsImport = {
  units: { code: string; label: string }[];
  people: {
    name: string;
    email?: string;
    rut?: string;
    phone?: string;
    /** Por defecto, vecino. */
    role?: ResidentRole;
    /** Viviendas por su `code`. El personal (conserjería, administración) no tiene. */
    units: { code: string; relation: UnitRelation }[];
    /** Patentes de la vivienda, tal como vienen (ej: "BBCC-12"). */
    plates?: { unitCode: string; plate: string }[];
  }[];
};

/**
 * Carga inicial del censo de mascotas (`npm run db:pets`), desde la planilla de un formulario anterior. Los campos
 * vienen como en el formulario de la app (texto); el script los valida con las mismas reglas y avisa lo que descarta.
 */
export type PetsImport = {
  pets: {
    /** Para los avisos, sin datos personales (ej: "fila 12 · Casa 4"). */
    source: string;
    /** Como en la app: "Casa 4". */
    unitLabel: string;
    name: string;
    species: string;
    speciesOther?: string;
    sex?: string;
    size?: string;
    color?: string;
    breed?: string;
    /** "AAAA-MM". */
    birthMonth?: string;
    /** "yes", "no" o vacío. */
    nationalRegistry?: string;
    chip?: string;
    /** "AAAA-MM-DD". */
    lastVaccineOn?: string;
    /** Foto, relativa a `private/`. Sin ella, la mascota va sin foto y su vivienda la sube en la app. */
    photo?: string;
  }[];
};

/** Acción registrada en la auditoría (mismos valores que `audit_log.action`). */
export type AuditAction = "INSERT" | "UPDATE" | "DELETE";

/** Un cambio de la auditoría: quién, qué tabla y registro, y los datos de antes y después. */
export type AuditEntry = {
  id: string;
  /** Tabla de la base, ej: "vehicles". */
  table: string;
  recordId?: string;
  action: AuditAction;
  /** Persona que hizo el cambio; sin ella, lo hizo el sistema (importación, tareas programadas). */
  actorId?: string;
  /** Conserje de turno, si fue la cuenta de conserjería con alguien identificado. */
  actorConciergeId?: string;
  oldData?: Record<string, unknown>;
  newData?: Record<string, unknown>;
  createdAt: string;
};

/** Estado de una solicitud de mantención (mismos valores que `maintenance_status` en la base). */
export type MaintenanceStatus = "open" | "in_progress" | "resolved" | "discarded";

/** De un espacio común (la ve todo el condominio) o de una vivienda (esa vivienda y la gestión). */
export type MaintenanceScope = "common" | "unit";

export type MaintenancePriority = "normal" | "urgent";

/** Un cambio de estado en el historial de una solicitud, con su nota. */
export type MaintenanceUpdate = {
  id: string;
  status: MaintenanceStatus;
  note?: string;
  authorName?: string;
  createdAt: string;
};

/** `report`: la del problema (antes); `resolution`: la del trabajo hecho (después), que sube la gestión. */
export type MaintenancePhotoKind = "report" | "resolution";

export type MaintenancePhoto = {
  id: string;
  width: number;
  height: number;
  sortOrder: number;
  kind: MaintenancePhotoKind;
};

/** Pregunta o respuesta entre quien reportó y la gestión. */
export type MaintenanceComment = {
  id: string;
  body: string;
  /** Solo si la escribió quien mira o si quien mira gestiona: la base no se lo entrega al resto. */
  authorId?: string;
  authorName?: string;
  /** La escribió quien reportó la solicitud ("Quien la reportó"), sin decir quién es. */
  byReporter: boolean;
  createdAt: string;
};

/** Lo que se reporta (ya validado). */
export type MaintenanceInput = {
  title: string;
  description: string;
  /** Id de una categoría de `config.maintenance.categories`. */
  category: string;
  priority: MaintenancePriority;
  scope: MaintenanceScope;
  /** Solo en las de una vivienda. */
  unitId?: string;
};

export type MaintenanceRequest = MaintenanceInput & {
  id: string;
  status: MaintenanceStatus;
  /** Quien la reportó: solo si es quien mira o si quien mira gestiona (la base no se lo entrega al resto). */
  reporterId?: string;
  reporterName?: string;
  assignee?: string;
  createdAt: string;
  startedAt?: string;
  resolvedAt?: string;
  photos: MaintenancePhoto[];
  /** Cuándo se borraron sus fotos por el plazo de conservación (cerrada hace más de ese plazo). */
  photosPurgedAt?: string;
  updates: MaintenanceUpdate[];
  comments: MaintenanceComment[];
  /** "A mí también me pasa": cuántos vecinos la apoyan y si quien mira es uno de ellos. */
  supportCount: number;
  supportedByMe: boolean;
  /** Cuándo se confirmó que quedó resuelta; `confirmedByReporter` false si la cerró la gestión. */
  confirmedAt?: string;
  confirmedByReporter?: boolean;
  /** Proveedor y costo: solo llegan para la gestión (en la base, RLS los oculta al resto). */
  cost?: { provider?: string; amount?: number };
};

/** Cambio de estado que hace la gestión; al resolver, proveedor y costo opcionales. */
export type MaintenanceStatusChange = {
  status: MaintenanceStatus;
  note?: string;
  assignee?: string;
  provider?: string;
  amount?: number;
};

/** Datos personales que se borran solos pasado un plazo (en la base, `community_settings.*_retention_months`). */
export type RetentionKey =
  | "reservations"
  | "visitors"
  | "frequentVisitors"
  | "audit"
  | "inactivePeople"
  | "maintenancePhotos"
  | "notifications"
  | "pets"
  | "parcels"
  | "announcements"
  | "logbook"
  | "certificates";

/** Meses que se guarda cada uno antes de borrarse. */
export type RetentionSettings = Record<RetentionKey, number>;

/**
 * Responsable de los datos personales para el aviso de privacidad (Ley 21.719): la comunidad, y el correo donde se
 * piden acceso, corrección o borrado. Null si la administración aún no lo completa.
 */
export type PrivacyContact = { controllerName: string | null; contactEmail: string | null };

/** Lo que muestra la página pública de privacidad, sin sesión: el responsable y los plazos de conservación. */
export type PublicPrivacyNotice = PrivacyContact & { retention: RetentionSettings };

/** Cuántas personas leyeron la versión vigente del aviso, de las que deben leerlo. */
export type PrivacyReadSummary = {
  read: number;
  total: number;
  /** Los conserjes, aparte: cada uno lo lee en su primer turno. Total 0 con el conserje de turno apagado. */
  concierges: { read: number; total: number };
};

/** Espacio usado en la nube: tamaño de la base y peso de las fotos de cada bucket, en bytes. */
export type CloudUsage = {
  databaseBytes: number;
  wallBytes: number;
  maintenanceBytes: number;
  petsBytes: number;
  parcelsBytes: number;
  announcementsBytes: number;
  logbookBytes: number;
  conciergesBytes: number;
};

/**
 * Aviso de la campana del header. La base guarda el tipo y sus datos (`notifications.kind` y `data`);
 * el texto lo arma la app (`lib/app-notifications.ts`), así vive en un solo lugar.
 */
export type NotificationData =
  | { kind: "maintenance-status"; requestId: string; title: string; status: MaintenanceStatus; note: string | null }
  | { kind: "maintenance-reply"; requestId: string; title: string; message: string }
  | { kind: "maintenance-urgent"; requestId: string; title: string; unitLabel: string | null }
  | { kind: "frequent-requested"; unitLabel: string; visitorName: string }
  | { kind: "frequent-plate-requested"; unitLabel: string; visitorName: string; plate: string }
  | { kind: "frequent-removed"; unitLabel: string; visitorName: string }
  | { kind: "frequent-plate-removed"; unitLabel: string; visitorName: string; plate: string }
  | { kind: "frequent-reviewed"; unitLabel: string; visitorName: string; approved: boolean; note: string | null }
  /** A los titulares: la caseta registró el ingreso de una visita frecuente, que entra sin anunciarse. */
  | { kind: "frequent-arrived"; visitorName: string; unitLabel: string }
  /** A quien autorizó una visita y pidió que no lo llamen: la caseta registró su ingreso. */
  | { kind: "pass-arrived"; visitorName: string; unitLabel: string }
  /** A la administración: una vivienda autorizó a una empresa (solo para que lo sepa). `visitOn`: "AAAA-MM-DD". */
  | { kind: "contractor-authorized"; unitLabel: string; company: string; visitorName: string; visitOn: string }
  /** A la administración: una vivienda registró un permiso por obra, que rige sin su visto bueno. */
  | { kind: "work-permit-requested"; unitLabel: string; spotId: string; startsOn: string; endsOn: string }
  /** A los titulares: la administración les dio uno, lo extendió o lo anuló. */
  | { kind: "work-permit-granted"; unitLabel: string; spotId: string; startsOn: string; endsOn: string }
  | { kind: "work-permit-extended"; spotId: string; endsOn: string }
  | { kind: "work-permit-cancelled"; spotId: string; reason: string }
  | { kind: "reservation-cancelled"; spotId: string; startsAt: string; endsAt: string }
  | { kind: "secure-login-reset"; totp: boolean; passkeys: number }
  | {
      kind: "contact-change";
      personName: string;
      unitLabel: string | null;
      change: "phone" | "plate-added" | "plate-removed";
      value: string;
    }
  | { kind: "wall-post"; postId: string; title: string; authorName: string | null }
  | { kind: "cloud-usage"; databasePercent: number; photosPercent: number }
  | { kind: "concierge-pending"; name: string }
  /** A quien la administración nombró responsable del comité. Lo que puede hacer se arma al leerla. */
  | { kind: "committee-responsible" }
  | {
      kind: "pet-lost";
      petId: string;
      name: string;
      species: PetSpecies;
      unitLabel: string | null;
      /** Ya no está perdida: encontrada o dada de baja (la ficha ya no se ve para todos). */
      resolved?: "found" | "inactive";
    }
  | { kind: "pet-found"; petId: string; name: string; species: PetSpecies; unitLabel: string | null }
  /** A la casa de una mascota: anda suelta, está en la caseta, dejó fecas… Nunca dice quién avisó. */
  | {
      kind: "pet-notice";
      noticeId: string;
      petId: string;
      name: string;
      reason: PetNoticeReason;
      note: string | null;
      /** Ya se cerró. */
      resolved?: boolean;
    }
  /** A quien envió el aviso: lo que respondió la casa. */
  | {
      kind: "pet-notice-reply";
      petId: string;
      name: string;
      answer: PetNoticeAnswer;
      by: string | null;
      unitLabel: string | null;
    }
  /** A la caseta: un vecino vio una mascota suelta o fecas. No dice quién. */
  | { kind: "pet-report"; reportKind: PetReportKind; species: PetReportSpecies; place: string }
  /** A quien avisó: qué se hizo, sin decir de quién es la mascota. */
  | { kind: "pet-report-reviewed"; outcome: Exclude<PetReportOutcome, "expired"> }
  /** Recordatorio general a las casas con perros o gatos. */
  | { kind: "pet-reminder"; species: "dog" | "cat" }
  /** A los titulares: la administración registró una mascota en su casa, o exige su autorización para la baja. */
  | { kind: "pet-managed"; petId: string; name: string; registered: boolean }
  /** A la administración: la casa pide la baja. */
  | {
      kind: "pet-removal-requested";
      petId: string;
      name: string;
      reason: PetRemovalReason;
      unitLabel: string | null;
    }
  /** A los titulares: lo que respondió la administración. */
  | { kind: "pet-removal-reviewed"; petId: string; name: string; approved: boolean; reply: string | null }
  | ({
      kind: "parcel-arrived";
      /** Se corrigió: no era para quien recibió este aviso (ya no ve la encomienda). */
      resolved?: "not-yours";
    } & ParcelNoticeData)
  | ({ kind: "parcel-reminder"; receivedAt: string; resolved?: "not-yours" } & ParcelNoticeData)
  | ({ kind: "parcel-picked-up"; pickedUpBy: string } & ParcelNoticeData)
  | ({ kind: "parcel-closed"; reason: ParcelCloseReason; note: string | null } & ParcelNoticeData)
  | { kind: "parcel-not-mine"; parcelId: string; recipientName: string; unitLabel: string }
  | ({ kind: "parcel-refused"; note: string | null } & ParcelNoticeData)
  /** A la administración: lleva días sin retirar. */
  | {
      kind: "parcel-unclaimed";
      parcelId: string;
      recipientName: string;
      unitLabel: string;
      days: number;
      letter: boolean;
    }
  /** Aviso de la conserjería o la administración. `announcement-alert`: además llega al celular. */
  | ({ kind: "announcement" } & AnnouncementNoticeData)
  | ({ kind: "announcement-alert" } & AnnouncementNoticeData)
  /** A quienes leen el libro de novedades: la caseta anotó un reclamo. */
  | { kind: "logbook-complaint"; entryId: string; activity: string; unitLabel: string | null }
  /** A todos: el super administrador programó una mantención de la app. `reminder`: el del día antes (al celular). */
  | ({ kind: "downtime-scheduled" } & DowntimeNoticeData)
  | ({ kind: "downtime-reminder" } & DowntimeNoticeData)
  /** A la administración: un vecino descargó un certificado de residencia en PDF. */
  | { kind: "certificate-issued"; certificateId: string; folio: number; unitLabel: string };

export type DowntimeNoticeData = { downtimeId: string; startsAt: string; endsAt: string; reason: string | null };

/**
 * Mantención de la app: mientras dura, solo entra el super administrador. Programada con aviso previo o encendida a
 * mano (`endsAt` null: hasta apagarla).
 */
export type Downtime = {
  id: string;
  /** ISO UTC. */
  startsAt: string;
  /** ISO UTC; null si se encendió a mano, hasta apagarla. */
  endsAt: string | null;
  /** Días antes en que aparece el aviso fijo a la comunidad (0: encendida a mano). */
  noticeDays: number;
  reason: string | null;
};

/** Lo que se pide al programar una mantención (ya validado). */
export type DowntimeInput = { startsAt: string; endsAt: string; noticeDays: number; reason: string | null };

export type AnnouncementNoticeData = {
  announcementId: string;
  title: string;
  type: AnnouncementKind;
  /** Ya terminó o ya apareció. */
  resolved?: boolean;
};

/** Lo que llevan los avisos de una encomienda a su destinatario. */
export type ParcelNoticeData = {
  parcelId: string;
  packages: number;
  courier: string;
  courierOther: string | null;
  refrigerated: boolean;
  /** Carta certificada; no viene en los avisos anteriores a esta opción. */
  letter?: boolean;
  /** Solo si el nombre no es de nadie de la casa (el aviso va a los titulares). */
  recipientName: string | null;
};

export type NotificationKind = NotificationData["kind"];

export type AppNotification = NotificationData & {
  id: string;
  /** ISO UTC. */
  createdAt: string;
  /** ISO UTC; null mientras no se lee. */
  readAt: string | null;
};

/**
 * Estado de un conserje (mismos valores que `concierges.status`): el reemplazo que se registra en la caseta
 * queda `pending` hasta que la gestión lo aprueba; `inactive`, dado de baja.
 */
export type ConciergeStatus = "approved" | "pending" | "rejected" | "inactive";

/** Titular (trabaja siempre aquí) o reemplazo (quien se registra en la caseta queda así). */
export type ConciergeKind = "regular" | "replacement";

/**
 * Conserje de la caseta (no tiene cuenta: usa la compartida de conserjería y se identifica con su PIN).
 * Lo ve la gestión, nunca su PIN.
 */
export type Concierge = {
  id: string;
  rut: string;
  firstName: string;
  lastName: string;
  status: ConciergeStatus;
  hasPin: boolean;
  /** ISO UTC, mientras su PIN está bloqueado por intentos fallidos. */
  lockedUntil: string | null;
  createdAt: string;
  /** Registró su huella (una passkey en su celular). */
  hasPasskey: boolean;
  kind: ConciergeKind;
  /** Versión de su foto (cambia con cada foto: va en la URL); null sin foto. */
  photo: string | null;
};

/** Quien está de turno o ingresó hoy, para los vecinos: solo su primer nombre y su foto. */
export type ConciergeOnDuty = {
  id: string;
  firstName: string;
  kind: ConciergeKind;
  /** Versión de su foto; null sin foto. */
  photo: string | null;
  /** ISO UTC: hasta cuándo está de turno; null si ya terminó. */
  until: string | null;
};

/** Un turno de la caseta ya registrado, para la administración. */
export type ConciergeShiftRecord = {
  id: string;
  conciergeId: string;
  name: string;
  kind: ConciergeKind;
  /** ISO UTC: cuándo se identificó. */
  startedAt: string;
  /** ISO UTC: el cambio de turno en que vencía. */
  endsAt: string;
  /** ISO UTC: cuándo lo cerró; null si siguió hasta el cambio de turno (o sigue de turno). */
  endedAt: string | null;
};

/** Los turnos de un período y desde cuándo hay registro (null si nunca hubo uno). */
export type ConciergeShiftHistory = { shifts: ConciergeShiftRecord[]; firstShiftAt: string | null };

/** Lo que se pide al cargar o editar un conserje (ya validado y normalizado). */
export type ConciergeInput = { rut: string; firstName: string; lastName: string };

/** Quien aparece en la lista de la caseta (sin RUT). */
export type ConciergeRosterEntry = {
  id: string;
  name: string;
  pending: boolean;
  hasPin: boolean;
  lockedUntil: string | null;
  /** Registró su huella: puede identificarse con su celular en vez del PIN. */
  hasPasskey: boolean;
  /** Versión del aviso de privacidad que leyó (null si nunca). */
  privacyNoticeRead: string | null;
};

/** Turno abierto en este equipo de la caseta. */
export type ConciergeShift = {
  id: string;
  conciergeId: string;
  name: string;
  pending: boolean;
  /** ISO UTC: el próximo cambio de turno. */
  endsAt: string;
  /** Versión del aviso de privacidad que leyó este conserje (null si nunca). */
  privacyNoticeRead: string | null;
};

/**
 * Para qué es el QR de la huella: registrarla (después del PIN) o identificarse con ella al empezar el turno.
 */
export type ConciergePasskeyPurpose = "register" | "verify";

/** La huella de un conserje: solo su llave pública (la huella nunca sale de su celular). */
export type ConciergePasskeyCredential = {
  /** Id de la credencial, en base64url. */
  id: string;
  /** Llave pública COSE, en base64url. */
  publicKey: string;
  signCount: number;
  transports: string[];
};

/**
 * Lo que necesita el celular del conserje para poner su huella (lo lee el servidor, sin sesión). `status`: si el QR
 * sigue sirviendo.
 */
export type ConciergePasskeyRequest = {
  id: string;
  purpose: ConciergePasskeyPurpose;
  /** Desafío en base64url. */
  challenge: string;
  conciergeId: string;
  firstName: string;
  name: string;
  status: "pending" | "expired" | "done";
  credential: ConciergePasskeyCredential | null;
};

/** Lo que ve la caseta mientras espera la huella. Con `done` y `verify`, el turno ya está abierto. */
export type ConciergePasskeyRequestStatus =
  | { status: "pending" | "expired" }
  | { status: "done"; purpose: ConciergePasskeyPurpose; shiftId: string | null; conciergeId: string; name: string };

/** Largo del PIN y horarios de cambio de turno ("08:00"), en la zona horaria del condominio. */
export type ConciergeSettings = { pinLength: 4 | 6; shiftTimes: string[] };

/** La mutual del personal de la caseta (nombre, número de emergencias y teléfono), para su ficha. */
export type WorkInsurance = { name: string | null; emergency: string | null; phone: string | null };

/** Especies del censo de mascotas (mismos valores que `pets.species`). */
export type PetSpecies = "dog" | "cat" | "hamster" | "rabbit" | "turtle" | "ferret" | "other";
export type PetSex = "male" | "female";
/** Solo los perros. */
export type PetSize = "small" | "medium" | "large";

/** Lo que se escribe en la ficha de una mascota. La vivienda se elige aparte. */
export type PetInput = {
  name: string;
  species: PetSpecies;
  /** Solo con `species: "other"` (ej: "Loro"). */
  speciesOther?: string;
  sex?: PetSex;
  size?: PetSize;
  /** Color o señas. */
  color?: string;
  breed?: string;
  /** Mes de nacimiento aproximado, "AAAA-MM". */
  birthMonth?: string;
  /** Inscrita en el Registro Nacional de Mascotas; sin responder, undefined. */
  nationalRegistry?: boolean;
  /** 15 dígitos; solo si está inscrita. */
  chip?: string;
  /** "AAAA-MM-DD". */
  lastVaccineOn?: string;
};

export type PetPhoto = { id: string; width: number; height: number; sortOrder: number };

/** Una mascota del censo. */
export type Pet = PetInput & {
  id: string;
  unitId: string;
  /** La baja la autoriza la administración: la registró ella o lo activó en la ficha. */
  managed?: boolean;
  /** En orden: la primera es la principal. La carga inicial puede no traer fotos. */
  photos: PetPhoto[];
  active: boolean;
  /** ISO UTC: desde cuándo está perdida; undefined si no lo está. */
  lostAt?: string;
  lostNote?: string;
  /** Quien la reportó perdida, si vive ahí (nombre corto); si fue el personal, undefined. */
  lostContactName?: string;
  lostContactPhone?: string;
  /** ISO UTC; para ordenar. */
  createdAt: string;
};

/** Por qué la casa pide la baja (mismos valores que `pet_removals.reason`). */
export type PetRemovalReason = "died" | "rehomed" | "not-ours" | "other";
/** inactive: salió del censo por otro camino (ej: la familia se fue). */
export type PetRemovalOutcome = "approved" | "rejected" | "inactive";

/** Solicitud de baja de una mascota que necesita la autorización de la administración. */
export type PetRemoval = {
  id: string;
  petId: string;
  reason: PetRemovalReason;
  note?: string;
  /** Nombre corto de quien la pidió. */
  requestedBy: string;
  /** ISO UTC. */
  createdAt: string;
  /** ISO UTC; undefined mientras espera respuesta. */
  closedAt?: string;
  outcome?: PetRemovalOutcome;
  /** Por qué no se autorizó. */
  reply?: string;
};

/** Por qué se avisa a la casa de una mascota (mismos valores que `pet_notices.reason`). */
export type PetNoticeReason = "loose" | "held" | "leash" | "waste" | "trespass" | "other";
/** Lo que responde la casa: va a buscarla (sigue abierto), listo o no es su mascota. */
export type PetNoticeAnswer = "on-way" | "resolved" | "not-ours";
export type PetNoticeOutcome = "resolved" | "not-ours" | "closed" | "replaced" | "lost" | "inactive" | "expired";

/** Aviso del personal a la casa de una mascota. No trae quién lo envió: la base no lo entrega. */
export type PetNotice = {
  id: string;
  petId: string;
  reason: PetNoticeReason;
  note?: string;
  /** ISO UTC. */
  createdAt: string;
  /** Nombre corto de quien respondió "Voy en camino". */
  onWayName?: string;
  /** ISO UTC; undefined mientras sigue abierto. */
  closedAt?: string;
  outcome?: PetNoticeOutcome;
};

/** Lo que un vecino le avisa a la caseta (mismos valores que `pet_reports`). */
export type PetReportKind = "loose" | "waste";
export type PetReportSpecies = "dog" | "cat" | "other";
/** notified: se avisó a su casa; logbook: quedó en el libro; gone: ya no estaba; expired: nadie lo revisó. */
export type PetReportOutcome = "notified" | "logbook" | "gone" | "expired";

/** Aviso de un vecino. No trae quién lo envió: ni la caseta lo sabe. */
export type PetReport = {
  id: string;
  kind: PetReportKind;
  species: PetReportSpecies;
  place: string;
  hasPhoto: boolean;
  /** ISO UTC. */
  createdAt: string;
};

/** Tipos de aviso (mismos valores que `announcements.kind`). */
export type AnnouncementKind = "works" | "service" | "lost_found" | "notice";

/** Cuándo ocurre: un día y, si se sabe, desde y hasta qué hora ("HH:MM", hora del condominio). */
export type AnnouncementWhen = {
  /** "AAAA-MM-DD". */
  eventOn?: string;
  fromTime?: string;
  /** Si es menor que `fromTime`, termina al día siguiente. */
  toTime?: string;
};

/** Lo que se corrige después de publicarlo. */
export type AnnouncementEdit = AnnouncementWhen & {
  title: string;
  body: string;
  /** "AAAA-MM-DD": último día en que se muestra como vigente. */
  visibleUntil: string;
};

export type AnnouncementInput = AnnouncementEdit & {
  kind: AnnouncementKind;
  /** Viviendas que lo reciben; vacío, todo el condominio. */
  unitIds: string[];
  /** También como notificación del celular. */
  push: boolean;
};

export type AnnouncementPhoto = { id: string; width: number; height: number; sortOrder: number };

/** Un aviso publicado. */
export type Announcement = AnnouncementInput & {
  id: string;
  /** Perfil de quien lo publicó: al vecino se le muestra el perfil, nunca el nombre. */
  authorRole: ResidentRole;
  authorId?: string;
  /** Conserje de turno que lo publicó (solo lo ve la gestión). */
  conciergeId?: string;
  photos: AnnouncementPhoto[];
  document?: { name: string; bytes: number };
  /** ISO UTC. */
  publishedAt: string;
  /** ISO UTC: ya terminó o ya apareció. */
  resolvedAt?: string;
  editedAt?: string;
  /** Si quien mira ya lo abrió. */
  read: boolean;
};

/** Viviendas en que alguien lo abrió, de las que lo recibieron. */
export type AnnouncementReadCount = { read: number; total: number };

/** Quién lo abrió y cuándo (solo el super administrador). */
export type AnnouncementReader = { name: string; unitLabel: string | null; readAt: string };

/** Aviso rápido: lo que se publica una y otra vez, ya escrito (ej: "Sala de basura cerrada"). */
export type AnnouncementTemplateInput = {
  kind: AnnouncementKind;
  title: string;
  body: string;
  /** Días a la vista desde que se publica (0: solo hoy; 1: hasta mañana). */
  visibleDays: number;
  /** Parte con "Avisar también al celular" marcado. */
  push: boolean;
};

export type AnnouncementTemplate = AnnouncementTemplateInput & { id: string };

/** Libro de novedades de la caseta: una novedad del turno o un reclamo (mismos valores que la base). */
export type LogbookKind = "novelty" | "complaint";
/** Solo un reclamo tiene estado. */
export type LogbookStatus = "open" | "closed";

/** Lo que anota la caseta. `unitId`, solo en un reclamo (ej: ruidos en la Casa 14). */
export type LogbookInput = {
  kind: LogbookKind;
  /** ISO UTC: cuándo pasó. */
  occurredAt: string;
  activity: string;
  notes: string;
  unitId: string | null;
};

/** Lo que decía antes de una corrección. */
export type LogbookVersion = { activity: string; notes: string; unitId: string | null; replacedAt: string };

export type LogbookPhoto = { id: string; width: number; height: number; sortOrder: number };

export type LogbookEntry = LogbookInput & {
  id: string;
  status: LogbookStatus | null;
  response: string | null;
  respondedAt: string | null;
  responderRole: ResidentRole | null;
  authorId: string | null;
  authorRole: ResidentRole;
  /** Conserje de turno que lo escribió; sin él, lo firma "Conserjería". */
  conciergeId: string | null;
  /** ISO UTC: cuándo se anotó (la corrección se permite hasta el fin de ese turno). */
  createdAt: string;
  editedAt: string | null;
  versions: LogbookVersion[];
  photos: LogbookPhoto[];
};

/** Frase rápida: lo que se anota en cada turno (ej: "Ronda perimetral sin novedades"). */
/** Frase rápida del libro: la actividad y, si la tiene, el detalle que llena al tocarla. */
export type LogbookPhrase = { id: string; text: string; notes: string };

/** `pending`: por entregar; `closed`: cerrada sin entregar, con su motivo. */
export type ParcelStatus = "pending" | "delivered" | "closed";
/** Por qué se cerró sin entregar (mismos valores que `parcels.close_reason`). */
export type ParcelCloseReason =
  | "moved"
  | "unclaimed"
  | "other"
  // * No se recibió, a pedido del vecino (la caseta lo registra desde su indicación).
  | "refused"
  // * Ya no se ofrecen: solo en registros anteriores.
  | "returned"
  | "administration";

/** Para quién es: una persona de la casa o, si el nombre no es de nadie de ahí, el nombre de la etiqueta. */
export type ParcelRecipient = { unitId: string } & (
  { recipientId: string; recipientName?: undefined } | { recipientId?: undefined; recipientName: string }
);

/** Lo que conserjería anota al registrar una encomienda (un registro por destinatario). */
export type ParcelInput = ParcelRecipient & {
  /** Paquetes (o cartas). */
  packages: number;
  /** Id de `config.parcels.couriers`, u "other" con `courierOther`. */
  courier: string;
  courierOther?: string;
  description?: string;
  fragile: boolean;
  refrigerated: boolean;
  /** Carta certificada: tiene plazos, así que siempre es importante. */
  letter: boolean;
};

/** Persona de fuera de la casa autorizada a retirar una encomienda: nombre y un documento. */
export type ParcelAuthorization = { name: string; rut?: string; foreignId?: string };

/**
 * Encomienda recibida en la caseta. La ven el personal y su destinatario, nunca el resto de la casa (un regalo
 * dejaría de ser sorpresa); con `forHolders`, los titulares.
 */
export type Parcel = Omit<ParcelInput, "recipientId" | "recipientName"> & {
  id: string;
  recipientId?: string;
  recipientName: string;
  /** El nombre no es de nadie de la casa. */
  forHolders: boolean;
  /** Carta certificada o anunciada como importante: se recuerda todos los días. */
  important: boolean;
  photo?: { width: number; height: number };
  status: ParcelStatus;
  /** ISO UTC. */
  receivedAt: string;
  /** Llegó a esta vivienda después, en una mudanza o al corregir la casa. */
  movedAt?: string;
  receivedConciergeId?: string;
  /** El vecino dijo "No es mío": hay que revisar el destinatario antes de entregarla. */
  notMineAt?: string;
  authorized?: ParcelAuthorization;
  deliveredAt?: string;
  /** Quien la retiró, si es de la casa. */
  deliveredToId?: string;
  deliveredToName?: string;
  deliveredConciergeId?: string;
  /** Aclaración posterior a la entrega (ej: se entregó a la casa equivocada y se recuperó). */
  deliveryNote?: string;
  closedAt?: string;
  closeReason?: ParcelCloseReason;
  closeNote?: string;
};

/** Qué pide el vecino a la caseta para la que espera. */
export type ParcelInstruction = "receive" | "important" | "reject";

/** Encomienda que alguien espera: la ven solo quien la anuncia y la caseta. */
export type ExpectedParcelInput = {
  unitId: string;
  courier: string;
  courierOther?: string;
  /** "AAAA-MM-DD". */
  expectedOn: string;
  /** Carta certificada: siempre "important". */
  letter: boolean;
  instruction: ParcelInstruction;
  /** Para reconocerla: número de pedido, tienda… */
  note?: string;
};
export type ExpectedParcel = ExpectedParcelInput & { id: string; personId: string };

/**
 * * Reglas de reserva de estacionamientos. Viven en la base (community_settings), que también las hace cumplir
 * * (reserve_parking_spot()); en modo demo salen de demo.ts.
 */
export type ParkingRules = {
  /** Duración máxima de una reserva, en horas. */
  maxHours: number;
  /** Reservas vigentes (en curso o futuras) que puede tener una misma vivienda. */
  maxActivePerUnit: number;
  /** Hasta cuántos días hacia adelante se puede reservar (evita reservas con semanas de anticipación). */
  bookingWindowDays: number;
  /** Bloques de tiempo en minutos para la hora de inicio y la duración. */
  slotMinutes: number;
};

/**
 * * Certificado de residencia en PDF: quién lo emite. Son datos reales de la administración y de la comunidad, que
 * * ella carga en la app: nunca van en la config ni en el repo.
 */
export type CertificateIssuer = {
  communityRut: string;
  address: string;
  commune: string;
  companyName: string;
  companyRut: string;
  representativeName: string;
  representativeRut: string;
  /** Días que el certificado es válido desde que se emite. */
  validityDays: number;
};

/** Una imagen del PDF (la firma del representante legal o el logo de la administración): PNG en base64 y su tamaño en píxeles. */
export type CertificateImage = { pngBase64: string; width: number; height: number };

/** Una persona tal como queda escrita en el certificado: nombre y documento ("RUT 12.345.678-5"). */
export type CertificatePerson = { name: string; document: string | null };

/** Un certificado emitido, para el registro de la administración. */
export type IssuedCertificate = {
  id: string;
  folio: number;
  code: string;
  unitLabel: string;
  people: CertificatePerson[];
  purpose: string | null;
  /** Nombre de quien lo descargó; null si ya no está en la app. */
  requestedBy: string | null;
  issuedAt: string;
  expiresAt: string;
};

/** Un certificado vigente de la vivienda, para volver a descargarlo (sin código ni quién lo pidió). */
export type UnitCertificate = Pick<
  IssuedCertificate,
  "id" | "folio" | "unitLabel" | "people" | "purpose" | "issuedAt" | "expiresAt"
>;

/** Todo lo que lleva el PDF: el certificado recién emitido, el emisor, la firma y, si lo cargó, el logo de la administración. */
export type CertificateDocument = IssuedCertificate & {
  communityName: string;
  issuer: CertificateIssuer;
  signature: CertificateImage;
  logo: CertificateImage | null;
};

/** Lo que muestra la verificación pública (el QR): sin RUT ni motivo. */
export type CertificateVerification = {
  folio: number;
  communityName: string;
  unitLabel: string;
  names: string[];
  issuedAt: string;
  expiresAt: string;
};
