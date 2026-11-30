import type { Resident, Unit } from "@/types/content";
import type { SiteConfig } from "@/types/site";
import * as santaHerminia from "./santa-herminia/config";
import * as santaHerminiaDemo from "./santa-herminia/demo";

export type Site = {
  config: SiteConfig;
  /** Viviendas y residentes ficticios para el modo demo (sin base de datos). */
  demo: {
    units: Unit[];
    residents: Resident[];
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

function resolveSite(): Site {
  const id = process.env.SITE_ID ?? DEFAULT_SITE;
  if (!(id in sites)) {
    throw new Error(
      `SITE_ID "${id}" no existe. Opciones: ${Object.keys(sites).join(", ")}`,
    );
  }
  return sites[id as SiteId];
}

export const activeSite = resolveSite();
