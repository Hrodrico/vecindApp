/**
 * Contrato de configuración de un condominio.
 * Todo lo que cambia de una comunidad a otra (identidad, colores, módulos activos y reglas)
 * vive aquí, nunca en los componentes.
 */

/** Colores en hexadecimal. Se exponen como variables CSS y clases de Tailwind. */
export type ThemeColors = {
  primary: string;
  primaryForeground: string;
  accent: string;
  accentForeground: string;
  /** Acento usado como texto sobre background y surface: versión más oscura de accent que cumple 4.5:1. */
  accentText: string;
  background: string;
  foreground: string;
  /** Fondo de tarjetas y secciones alternas. */
  surface: string;
  /** Texto secundario. */
  muted: string;
  border: string;
  /** Errores de formulario (borde y mensaje del campo inválido); 4.5:1 sobre background y surface. */
  danger: string;
  /** Texto sobre un fondo danger (ej: la marca "Bloqueada" de una vivienda); 4.5:1 sobre danger. */
  dangerForeground: string;
  /** Verde del semáforo (ej: estacionamiento libre); siempre con su texto, nunca el color solo. */
  success: string;
  /** Texto sobre un fondo success; 4.5:1 sobre success. */
  successForeground: string;
  /** Azul del estacionamiento libre para personas con discapacidad, como se pintan en Chile; siempre con su texto. */
  accessible: string;
  /** Texto sobre un fondo accessible; 4.5:1 sobre accessible. */
  accessibleForeground: string;
  /** Amarillo del semáforo (ej: libre, pero una reserva empieza pronto); siempre con su texto. */
  warning: string;
  /** Texto sobre un fondo warning; 4.5:1 sobre warning. */
  warningForeground: string;
  /**
   * Las 4 partes de un gráfico de anillo (indicadores), en este orden: cada una se distingue de sus vecinas,
   * también con daltonismo (validado con el validador de paletas). Siempre con su leyenda, nunca el color solo.
   */
  chart1: string;
  chart2: string;
  chart3: string;
  chart4: string;
};

/** Módulos de la app que se pueden activar por condominio. El inicio siempre está activo. */
export type ModuleKey =
  | "parking"
  | "wall"
  | "visitors"
  | "community"
  | "maintenance"
  | "pets"
  | "parcels"
  | "announcements"
  | "logbook"
  | "indicators";

/**
 * Secciones dentro de un módulo que una comunidad puede no tener. Dependen de su módulo
 * (ver `featureParents` en lib/features.ts): si el módulo se apaga, se apagan con él.
 */
export type FeatureKey =
  | "parkingPassCard"
  | "parkingWorkPermit"
  | "communityDocuments"
  | "communityInfo"
  | "communityCommitteeEdits"
  | "visitorsIdScan"
  | "visitorsFrequent"
  | "visitorsPass"
  | "maintenanceSupport"
  | "residenceCertificate"
  | "residenceCertificatePdf"
  | "requestsCommitteeCopy"
  | "committeeVehicles"
  | "contactChangeConcierge"
  | "loginPasskey"
  | "loginTotp"
  | "emailNotices"
  | "pushNotices"
  | "intercom"
  | "committeeModules"
  | "committeeWall"
  | "committeeMaintenance"
  | "committeePets"
  | "committeeAnnouncements"
  | "committeeLogbook"
  | "conciergeShift"
  | "conciergeFingerprint"
  | "conciergeOnDuty"
  | "conciergeCommitteeManage"
  | "conciergeWall"
  | "conciergeMaintenance";

/** Todo lo que se puede encender o apagar desde Administración. */
export type ToggleKey = ModuleKey | FeatureKey;

export type ParkingSpot = {
  /** Identificador estable (ej: "1"); no cambiarlo si ya hay reservas. */
  id: string;
  /** Nombre visible, ej: "Estacionamiento 1". */
  label: string;
  /**
   * Reservado para personas con discapacidad. Si está todo ocupado lo puede reservar cualquiera,
   * pero debe aceptar que moverá el vehículo si llega alguien que lo necesite.
   */
  accessible?: boolean;
};

/** Plazo de las visitas que ocupan un estacionamiento de visitas. */
export type VisitorRules = {
  /** Minutos antes de que venza el plazo en que conserjería ve el aviso (para avisar a la vivienda). */
  warningMinutes: number;
  /** Horas que conserjería o la administración pueden sumar al plazo, ej: [1, 2, 4]. */
  extendHourOptions: number[];
  /** Teléfono de la visita en el registro de ingreso: no se pregunta, opcional u obligatorio. */
  phone: "hidden" | "optional" | "required";
};

/**
 * Fotos del muro. La app las comprime en el celular antes de subirlas (WebP, o JPEG si el navegador
 * no codifica WebP) y el servidor vuelve a validar cantidad, dimensiones y peso.
 */
/**
 * Cómo se comprimen y validan las fotos que sube la gente (muro, mantención): el navegador las
 * comprime (`lib/image-compress.ts`) y el servidor las vuelve a validar (`validatePhoto()`).
 */
export type PhotoRules = {
  /** Lado mayor en píxeles: las más grandes se reducen. */
  maxPhotoDimension: number;
  /** Peso máximo por foto ya comprimida, en bytes (tope del bucket: 2 MB). */
  maxPhotoBytes: number;
  /** Calidad inicial de compresión (0 a 1); baja sola si la foto supera el peso máximo. */
  photoQuality: number;
  /** Lado mayor de la miniatura (grilla del muro, tiras de miniaturas), en píxeles. */
  thumbDimension: number;
  /** Peso máximo de la miniatura, en bytes. */
  thumbMaxBytes: number;
};

/** Categoría de una solicitud de mantención (ej: "Iluminación"). `id` se guarda en la base: no cambiarlo si ya hay solicitudes. */
export type MaintenanceCategory = { id: string; label: string };

/** Mantención: categorías del condominio, fotos por solicitud y cuántas se listan por página. */
export type MaintenanceRules = PhotoRules & {
  categories: MaintenanceCategory[];
  /** Plazo para resolver según la prioridad, en horas: pasado el plazo se marca vencida. */
  dueHours: { urgent: number; normal: number };
  /** Días que tiene quien reportó para decir si quedó bien; sin respuesta, se confirma sola. */
  confirmAfterDays: number;
  maxPhotosPerRequest: number;
};

/**
 * Certificado de residencia (en Solicitudes): la app envía a la administración la solicitud ya escrita.
 * `template` admite {condominio}, {vivienda}, {personas}, {motivo}, {solicitante} y {fecha}.
 */
export type ResidenceCertificateRules = {
  template: string;
  /** Motivos que se sugieren al escribirlo (ej: "Registro Social de Hogares"). */
  purposes: string[];
  /**
   * Texto del certificado en PDF (sección `residenceCertificatePdf`), en párrafos separados por una línea en
   * blanco: {empresa}, {rutEmpresa}, {representante}, {rutRepresentante}, {condominio}, {rutCondominio},
   * {direccion}, {comuna}, {personas}, {reside} ("Reside" o "Residen"), {vive} ("vive" o "viven"), {vivienda},
   * {motivo} y {fecha}. Un párrafo entre asteriscos (`*…*`) va en negrita. La firma, el folio y el QR los
   * agrega la app.
   */
  document: string;
  /** El párrafo de {motivo} si se escribió uno ({motivo} dentro es el texto del vecino) y si no. */
  purposeLine: string;
  noPurposeLine: string;
};

/** Censo de mascotas: fotos de cada una. */
export type PetRules = PhotoRules & {
  /** Fotos por mascota, de 1 a 3 (la primera es la principal). */
  maxPhotosPerPet: number;
};

/** Empresa que despacha encomiendas. `id` se guarda en la base: no cambiarlo. "Otra" siempre está y no va aquí. */
export type ParcelCourier = { id: string; label: string };

/** Encomiendas: empresas de la lista y la foto de cada paquete. */
export type ParcelRules = PhotoRules & { couriers: ParcelCourier[] };

/** Avisos: fotos de cada uno y peso del documento (PDF). */
export type AnnouncementRules = PhotoRules & {
  /** Fotos por aviso, de 1 a 3. */
  maxPhotos: number;
  /** Peso máximo del PDF, en bytes (viaja completo en una Server Action: menos de `bodySizeLimit`). */
  maxDocumentBytes: number;
};

/** Libro de novedades: fotos de cada registro (ej: el daño en el portón). */
export type LogbookRules = PhotoRules & {
  /** Fotos por registro, de 0 a 3. */
  maxPhotos: number;
};

/** Cómo se nombra un cargo: en masculino o en femenino. Sin elegir, el nombre neutro del cargo ("Presidente/a"). */
export type CommitteeForm = "male" | "female";

/**
 * Cargo del comité, en el orden en que salen en el directorio. `id` se guarda en la base (`people.committee_position`):
 * no cambiarlo. `label` es el nombre que elige la administración y el que se muestra si la persona no eligió su forma
 * ("Presidente/a"); con `forms`, cada integrante elige en Mi Perfil cómo aparece ("Presidente" o "Presidenta").
 */
export type CommitteePosition = { id: string; label: string; forms?: Record<CommitteeForm, string> };

/** Comité: sus cargos cambian entre comunidades (ej: presidente, tesorero, secretario y asesores). */
export type CommitteeRules = { positions: CommitteePosition[] };

export type WallRules = PhotoRules & {
  /** Fotos por publicación. */
  maxPhotosPerPost: number;
  /** Caracteres del texto que muestra cada tarjeta; si es más largo se corta y ofrece "Ver más". */
  excerptLength: number;
};

/** Ícono de un aviso; la página lo traduce a un SVG. */
export type ParkingNoticeIcon = "visitors" | "works" | "fine" | "card" | "info";

/**
 * Norma que el vecino debe conocer antes de reservar (ej: solo visitas, multas, tarjeta de
 * estacionamiento). Cada condominio define las suyas.
 */
export type ParkingNotice = {
  /** Identificador estable, ej: "pass-card". */
  id: string;
  /** Muestra el aviso. Apagarlo sin borrar el texto sirve si la norma se suspende por un tiempo. */
  enabled: boolean;
  /** Sección de la que depende: apagada en Administración (o no contratada), la norma no se muestra. */
  feature?: FeatureKey;
  icon: ParkingNoticeIcon;
  title: string;
  message: string;
};

/** Lo que el reglamento pide a quien hace una obra en su casa; se muestra junto al permiso por obra. */
export type WorkRules = {
  title: string;
  /** Qué enviar y a quién para que la autoricen. */
  message: string;
  /** Normas que debe cumplir, ej: el horario de los trabajos con ruido. */
  points: string[];
};

export type SiteConfig = {
  /** Nombre de la comunidad, sin su tipo, ej: "Santa Herminia IV". */
  name: string;
  /** Qué es la comunidad, delante del nombre donde va completo (el ingreso, el PDF del certificado), ej: "Condominio" o "Edificio". */
  kind: string;
  /**
   * Nombre corto: header en móvil, título de la pestaña y nombre de la app instalada (máx. 20
   * caracteres). En la pantalla de inicio del celular puede verse recortado si pasa de ~12.
   */
  shortName: string;
  tagline: string;
  description: string;
  /** URL pública canónica, sin "/" final. */
  url: string;
  /** BCP 47, ej: "es-CL". */
  locale: string;
  /** Zona horaria IANA del condominio, ej: "America/Santiago". Las reservas se interpretan en ella. */
  timeZone: string;
  /** Contacto de la administración. */
  contact: {
    email?: string;
    phone?: string;
  };
  branding: {
    /** Ruta en /public. Si se omite, se muestra el nombre como texto. */
    logo?: string;
    /** Versión del logo para modo oscuro (ruta en /public). Sin valor, se usa `logo` en ambos modos. */
    logoDark?: string;
    /**
     * Símbolo de la comunidad (siempre en /public/logos, ver `lib/brand.ts`): PNG cuadrado, blanco sobre fondo transparente.
     * Se usa en el ícono de la app y, teñido con el color primario, junto al nombre en el header.
     * Sin valor, el ícono muestra las iniciales.
     */
    mark?: string;
    /**
     * Logo completo (ruta en /public) para la portada de los PDF: PNG claro con transparencia, va sobre el color
     * principal. Sin valor, la portada lleva el símbolo y el nombre.
     */
    cover?: string;
  };
  theme: ThemeColors;
  /**
   * Paleta para el modo oscuro. Si existe, la app sigue la preferencia del sistema y muestra
   * un botón para cambiar entre claro y oscuro (la elección se recuerda).
   */
  themeDark?: ThemeColors;
  /**
   * Módulos contratados por el condominio (los decide quien mantiene la app). Uno contratado
   * además se puede encender o apagar desde la app (ver getEnabledModules en lib/data.ts).
   */
  modules: Record<ModuleKey, boolean>;
  /** Secciones contratadas dentro de los módulos. También se encienden o apagan desde la app. */
  features: Record<FeatureKey, boolean>;
  /** Nombres visibles de cada módulo. */
  labels: Record<ModuleKey, string>;
  parking: {
    spots: ParkingSpot[];
    /** Avisos sobre el formulario de reserva, en este orden. */
    notices?: ParkingNotice[];
    workRules?: WorkRules;
  };
  wall: WallRules;
  visitors: VisitorRules;
  maintenance: MaintenanceRules;
  pets: PetRules;
  parcels: ParcelRules;
  announcements: AnnouncementRules;
  /** Foto de cada conserje (una sola versión, sin miniatura). */
  concierges: PhotoRules;
  logbook: LogbookRules;
  committee: CommitteeRules;
  residenceCertificate: ResidenceCertificateRules;
};
