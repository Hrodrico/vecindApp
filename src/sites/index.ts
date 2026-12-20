import type {
  AnnouncementKind,
  AnnouncementTemplateInput,
  ConciergeInput,
  DirectoryFile,
  ExpectedParcelInput,
  LogbookKind,
  MaintenanceInput,
  MaintenanceStatus,
  ParcelInput,
  ParkingRules,
  PetInput,
  Resident,
  ResidentRole,
  Unit,
} from "@/types/content";
import type { SiteConfig } from "@/types/site";
import * as santaHerminiaIv from "./santa-herminia-iv/config";
import * as santaHerminiaIvDemo from "./santa-herminia-iv/demo";

/**
 * Encomienda ficticia: el destinatario, por su correo en `residents`, o un nombre que no es de la casa; recibida
 * hace `daysAgo` días. Con `delivered`, la retiró el mismo destinatario (o el primer vecino de la casa).
 */
export type DemoParcel = Omit<ParcelInput, "recipientId" | "recipientName"> & {
  recipientEmail?: string;
  recipientName?: string;
  daysAgo: number;
  delivered?: boolean;
};

/** Aviso ficticio: publicado hace `daysAgo` días por la primera persona con ese perfil. */
export type DemoAnnouncement = {
  kind: AnnouncementKind;
  title: string;
  body: string;
  authorRole: ResidentRole;
  daysAgo: number;
  /** Ocurre en tantos días (0: hoy). */
  eventInDays?: number;
  fromTime?: string;
  toTime?: string;
  /** Días que queda a la vista desde hoy; negativo, ya venció. */
  visibleDays: number;
  unitIds?: string[];
};

/**
 * Registro ficticio del libro de novedades: anotado por la conserjería hace `hoursAgo` horas. Un reclamo con
 * `response` ya lo respondió la administración y, con `closed`, lo cerró.
 */
export type DemoLogbookEntry = {
  kind: LogbookKind;
  activity: string;
  notes?: string;
  hoursAgo: number;
  unitId?: string;
  response?: string;
  closed?: boolean;
};

export type Site = {
  config: SiteConfig;
  /** Viviendas y residentes ficticios para el modo demo (sin base de datos). */
  demo: {
    units: Unit[];
    residents: Resident[];
    /** Directorio ficticio. El real se lee de `private/<id>/directory.json` (ver lib/data.ts). */
    directory: DirectoryFile;
    /** Reglas de reserva de estacionamientos (en Supabase viven en community_settings). */
    parkingRules: ParkingRules;
    /** Patentes ficticias por vivienda (sin guion, ej: "BBCC12"). */
    vehicles?: { unitId: string; plate: string }[];
    /** Solicitudes de mantención ficticias (quien reporta, por su correo en `residents`). */
    maintenance?: (MaintenanceInput & { reporterEmail: string; status: MaintenanceStatus; assignee?: string })[];
    /** Conserjes ficticios de la caseta (conserje de turno). */
    concierges?: ConciergeInput[];
    /** Mascotas ficticias por vivienda; con `lostNote`, perdida (la reportó el primer vecino de la casa). */
    pets?: (PetInput & { unitId: string; lostNote?: string })[];
    parcels?: DemoParcel[];
    announcements?: DemoAnnouncement[];
    /** Avisos rápidos ficticios (los que la caseta repite). */
    announcementTemplates?: AnnouncementTemplateInput[];
    logbook?: DemoLogbookEntry[];
    /** Frases rápidas ficticias del libro. */
    /** Frases rápidas del libro, con un detalle opcional. */
    logbookPhrases?: { text: string; notes?: string }[];
    /** Anuncio de una encomienda que alguien espera, en `daysAhead` días más. */
    expectedParcels?: (Omit<ExpectedParcelInput, "expectedOn" | "courierOther"> & {
      personEmail: string;
      daysAhead: number;
    })[];
  };
};

/**
 * * La comunidad de este repo (un repo por comunidad). Para llevar la app a otra, se clona todo y aquí se
 * * cambia su carpeta (config.ts + demo.ts): ver "Llevar la app a otra comunidad" en docs/arquitectura.md.
 */
export const sites = {
  "santa-herminia-iv": { config: santaHerminiaIv.config, demo: santaHerminiaIvDemo },
} satisfies Record<string, Site>;

type SiteId = keyof typeof sites;

const DEFAULT_SITE: SiteId = "santa-herminia-iv";

function resolveSiteId(): SiteId {
  const id = process.env.SITE_ID ?? DEFAULT_SITE;
  if (!(id in sites)) {
    throw new Error(`SITE_ID "${id}" no existe. Opciones: ${Object.keys(sites).join(", ")}`);
  }
  return id as SiteId;
}

export const activeSiteId = resolveSiteId();
export const activeSite: Site = sites[activeSiteId];
