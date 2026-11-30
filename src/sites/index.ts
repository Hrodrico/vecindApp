import type { CommunityDirectory, Resident, Unit } from "@/types/content";
import type { SiteConfig } from "@/types/site";
import * as santaHerminia from "./santa-herminia/config";
import * as santaHerminiaDemo from "./santa-herminia/demo";

export type Site = {
  config: SiteConfig;
  /** Viviendas y residentes ficticios para el modo demo (sin base de datos). */
  demo: {
    units: Unit[];
    residents: Resident[];
    /** Directorio ficticio. El real se lee de `private/<id>/directory.json` (ver lib/data.ts). */
    directory: CommunityDirectory;
  };
};

/**
 * Condominios disponibles. Para llevar la app a otra comunidad, agrega su carpeta aquí
 * (config.ts + demo.ts) y despliégala con SITE_ID=<id>.
 */
export const sites = {
  "santa-herminia": { config: santaHerminia.config, demo: santaHerminiaDemo },
} satisfies Record<string, Site>;

type SiteId = keyof typeof sites;

const DEFAULT_SITE: SiteId = "santa-herminia";

function resolveSiteId(): SiteId {
  const id = process.env.SITE_ID ?? DEFAULT_SITE;
  if (!(id in sites)) {
    throw new Error(
      `SITE_ID "${id}" no existe. Opciones: ${Object.keys(sites).join(", ")}`,
    );
  }
  return id as SiteId;
}

export const activeSiteId = resolveSiteId();
export const activeSite: Site = sites[activeSiteId];
