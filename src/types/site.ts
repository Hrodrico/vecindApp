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
};

/** Módulos de la app que se pueden activar por condominio. El inicio siempre está activo. */
export type ModuleKey = "parking";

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

/** Aviso para condominios que entregan una tarjeta de estacionamiento a las visitas. */
export type ParkingPassCard = {
  /** Muestra el aviso. Apagarlo sin borrar el texto sirve si la tarjeta se suspende por un tiempo. */
  enabled: boolean;
  title: string;
  /** Qué hacer con la tarjeta y qué pasa si no se devuelve. */
  message: string;
};

export type SiteConfig = {
  /** Nombre completo, ej: "Condominio Santa Herminia IV". */
  name: string;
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
  /** Nombres visibles de cada módulo. */
  labels: Record<ModuleKey, string>;
  parking: {
    spots: ParkingSpot[];
    rules: ParkingRules;
    /** Solo si el condominio usa tarjeta de estacionamiento para visitas. */
    passCard?: ParkingPassCard;
  };
};
