import { addDays, localDate, zonedToUtc } from "@/lib/datetime";

/** Búsqueda de los historiales de la caseta (visitas y encomiendas), que viaja en la URL: ?desde, ?hasta y ?buscar. */
export type HistorySearch = {
  /** Días elegidos, "AAAA-MM-DD". */
  from: string;
  to: string;
  today: string;
  query: string;
  /** Esos días completos en la zona del condominio (hasta las 00:00 del día siguiente); null si no hay un período. */
  range: { from: Date; to: Date } | null;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Lee la búsqueda de la URL. Sin fechas (o con una que no sirve), los últimos `defaultDays` días. */
export function parseHistorySearch(
  params: Record<string, string | string[] | undefined>,
  { now, timeZone, defaultDays }: { now: Date; timeZone: string; defaultDays: number },
): HistorySearch {
  const param = (name: string) => {
    const value = params[name];
    return typeof value === "string" ? value : "";
  };
  const today = localDate(now, timeZone);
  const to = DATE.test(param("hasta")) ? param("hasta") : today;
  const from = DATE.test(param("desde")) ? param("desde") : addDays(to, -(defaultDays - 1));
  const start = zonedToUtc(from, "00:00", timeZone);
  const end = zonedToUtc(addDays(to, 1), "00:00", timeZone);
  return {
    from,
    to,
    today,
    query: param("buscar").trim().slice(0, 80),
    range: start && end && start < end ? { from: start, to: end } : null,
  };
}

/** Enlace a una página de resultados, con la misma búsqueda. */
export function historyHref(path: string, { from, to, query }: HistorySearch, page: number): string {
  const search = new URLSearchParams({ desde: from, hasta: to });
  if (query) search.set("buscar", query);
  if (page > 1) search.set("pagina", String(page));
  return `${path}?${search}`;
}
