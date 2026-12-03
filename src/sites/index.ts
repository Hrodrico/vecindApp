import type { CommunityDirectory, MaintenanceInput, MaintenanceStatus, Resident, Unit } from "@/types/content";
import type { SiteConfig } from "@/types/site";
import * as santaHerminiaIv from "./santa-herminia-iv/config";
import * as santaHerminiaIvDemo from "./santa-herminia-iv/demo";

export type Site = {
  config: SiteConfig;
  /** Viviendas y residentes ficticios para el modo demo (sin base de datos). */
  demo: {
    units: Unit[];
    residents: Resident[];
    /** Directorio ficticio. El real se lee de `private/<id>/directory.json` (ver lib/data.ts). */
    directory: CommunityDirectory;
    /** Patentes ficticias por vivienda (sin guion, ej: "BBCC12"). */
    vehicles?: { unitId: string; plate: string }[];
    /** Solicitudes de mantención ficticias (quien reporta, por su correo en `residents`). */
    maintenance?: (MaintenanceInput & { reporterEmail: string; status: MaintenanceStatus; assignee?: string })[];
    /** Correo ficticio del comité (copia de las solicitudes). */
    committeeEmail?: string;
  };
};

/**
 * Condominios disponibles. Para llevar la app a otra comunidad, agrega su carpeta aquí
 * (config.ts + demo.ts) y despliégala con SITE_ID=<id>.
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
