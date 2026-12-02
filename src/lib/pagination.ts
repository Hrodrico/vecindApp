/** Paginación de listas (muro, auditoría): cuántas páginas hay y cuál se pidió en la URL. */

/** Cantidad de páginas de una lista (al menos una, aunque esté vacía). */
export function pageCount(total: number, perPage: number): number {
  return Math.max(1, Math.ceil(total / perPage));
}

/** Página pedida en la URL (?pagina=2), acotada a las que existen. Sin valor o inválida: la primera. */
export function parsePage(value: string | string[] | undefined, pages: number): number {
  const page = Number(typeof value === "string" ? value : undefined);
  return Number.isInteger(page) && page >= 1 ? Math.min(page, pages) : 1;
}
