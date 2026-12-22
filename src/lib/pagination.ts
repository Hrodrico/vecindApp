/** Paginación de listas (muro, auditoría): cuántas páginas hay y cuál se pidió en la URL. */

/**
 * * Cuántos se muestran por página, según la forma de la lista: una decisión de diseño, no del condominio.
 * * `grid` (12) sirve para 1, 2 y 3 columnas sin dejar una fila coja; `list` (20), para una sola columna.
 */
export const PAGE_SIZE = { grid: 12, list: 20 } as const;

/** Cantidad de páginas de una lista (al menos una, aunque esté vacía). */
export function pageCount(total: number, perPage: number): number {
  return Math.max(1, Math.ceil(total / perPage));
}

/** Página pedida en la URL (?pagina=2), acotada a las que existen. Sin valor o inválida: la primera. */
export function parsePage(value: string | string[] | undefined, pages: number): number {
  const page = Number(typeof value === "string" ? value : undefined);
  return Number.isInteger(page) && page >= 1 ? Math.min(page, pages) : 1;
}

/** Los elementos de una página (desde 1). */
export function pageSlice<T>(items: readonly T[], page: number, perPage: number): T[] {
  return items.slice((page - 1) * perPage, page * perPage);
}

/** Un número de página o el salto entre dos (se muestra "…"). */
export type PageItem = number | "gap";

/**
 * * Las páginas que muestra el paginador: la primera, la última y la actual, con "…" en los saltos.
 * * Siempre caben 5 en una fila del celular de 360 px (44 px cada una, más las flechas): con 25 páginas,
 * * "1 … 13 … 25". Hasta 5 páginas, todas. A las vecinas de la actual se llega con las flechas.
 */
export function pageItems(page: number, count: number): PageItem[] {
  const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
  if (count <= 5) return range(1, count);
  // * Ventana de una sola página (la actual), corrida para que la fila tenga siempre 5 elementos.
  const start = Math.max(Math.min(page, count - 2), 3);
  return [1, start > 3 ? "gap" : 2, start, start < count - 2 ? "gap" : count - 1, count];
}
