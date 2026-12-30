import {
  canViewIndicator,
  canViewSnapshot,
  favoriteKey,
  highlights,
  type IndicatorData,
  type IndicatorMetric,
} from "@/lib/indicators";
import { moduleHrefs } from "@/lib/navigation";
import type { ModuleKey } from "@/types/site";
import type { IndicatorContext, SectionId, SectionView } from "./view-types";

export { csvKeys, csvLabel } from "./csv-rows";
export { indicatorSections } from "./sections";
export type * from "./view-types";

export const INDICATORS_HREF = moduleHrefs.indicators;

/** Una tarjeta de favorito en el inicio: el área, el indicador y su número de ahora, con enlace a su gráfico. */
export type FavoriteView = {
  key: string;
  /** Id del elemento en /indicadores, para llegar a él desde el inicio. */
  anchor: string;
  href: string;
  area: string;
  title: string;
  value: string;
  detail?: string;
  /** Las barras de los 12 meses, si es un gráfico por mes. */
  bars?: (number | null)[];
};

/** Id del elemento de un indicador en la página (el enlace del inicio lleva ahí). */
export function itemAnchor(sectionId: SectionId, itemId: string): string {
  return `${sectionId}--${itemId}`.replaceAll(".", "-");
}

/**
 * * Todo lo que la persona puede marcar como favorito, con lo que muestra su tarjeta: los gráficos por mes (el mes
 * * en curso y el anterior), los repartos (el total o el mayor) y los números destacados. Solo lo que ve ahora.
 */
export function favoriteCatalog(sections: SectionView[]): Map<string, FavoriteView> {
  const catalog = new Map<string, FavoriteView>();
  const add = (section: SectionView, id: string, view: Omit<FavoriteView, "key" | "anchor" | "href" | "area">) => {
    const anchor = itemAnchor(section.id, id);
    const key = favoriteKey(section.id, id);
    catalog.set(key, { key, anchor, href: `${INDICATORS_HREF}#${anchor}`, area: section.title, ...view });
  };
  for (const section of sections) {
    for (const stat of section.stats)
      add(section, stat.id, { title: stat.label, value: stat.value, detail: stat.detail });
    for (const item of section.charts) {
      const [previous, current] = item.points.slice(-2);
      add(section, item.id, {
        title: item.title,
        value: current?.display ?? "Sin datos",
        detail: previous ? `${previous.longLabel.split(" ")[0]}: ${previous.display}` : undefined,
        bars: item.points.map((point) => point.value),
      });
    }
    for (const item of section.breakdowns) {
      const [top] = item.items;
      add(section, item.id, {
        title: item.title,
        value: item.donut ? item.donut.totalDisplay : (top?.label ?? "Sin datos"),
        detail: top ? (item.donut ? `${item.donut.totalLabel} · más: ${top.label}` : top.display) : undefined,
      });
    }
  }
  return catalog;
}

/** Los favoritos de la persona que aún ve, en el orden en que los marcó. */
export function favoriteViews(sections: SectionView[], keys: string[]): FavoriteView[] {
  const catalog = favoriteCatalog(sections);
  return keys.flatMap((key) => catalog.get(key) ?? []);
}

/** Nombre de cada indicador en "Lo que cambió" (en plural, para "subieron" o "bajaron"). */
const highlightNames: Partial<Record<IndicatorMetric, string>> = {
  "parking.reservations": "las reservas de estacionamientos",
  "maintenance.reported": "las solicitudes reportadas",
  "visitors.entries": "las visitas",
  "parcels.received": "las encomiendas",
  "logbook.complaints": "los reclamos",
  "app.active_units": "las viviendas que ingresaron a la app",
  "wall.posts": "las publicaciones del muro",
};

const highlightModules: Partial<Record<IndicatorMetric, ModuleKey>> = {
  "parking.reservations": "parking",
  "maintenance.reported": "maintenance",
  "visitors.entries": "visitors",
  "parcels.received": "parcels",
  "logbook.complaints": "logbook",
  "wall.posts": "wall",
};

/** "Lo que cambió este mes", solo con lo que el perfil ve. */
export function indicatorHighlights(data: IndicatorData, ctx: IndicatorContext): string[] {
  const names = Object.fromEntries(
    (Object.entries(highlightNames) as [IndicatorMetric, string][]).filter(([metric]) => {
      const moduleKey = highlightModules[metric];
      if (moduleKey && !ctx.modules[moduleKey]) return false;
      return metric === "app.active_units" ? canViewSnapshot(ctx.actor) : canViewIndicator(ctx.actor, metric);
    }),
  );
  return highlights(data.rows, ctx.months, ctx.locale, names).map((item) => item.text);
}
