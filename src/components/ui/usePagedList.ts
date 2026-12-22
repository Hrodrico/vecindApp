"use client";

import { useState } from "react";
import { pageCount, pageSlice } from "@/lib/pagination";

/**
 * Paginación de una lista que ya está en el navegador (filtrada por un buscador o un filtro), sin cambiar la URL.
 * * `filterKey` resume el buscador y los filtros: si cambia, vuelve a la primera página.
 * * Al cambiar de página, `Pagination` lleva la vista y el foco a la lista (va justo antes de él).
 */
export function usePagedList<T>(items: readonly T[], perPage: number, filterKey = "") {
  const [state, setState] = useState({ page: 1, filterKey });
  const pages = pageCount(items.length, perPage);
  const page = Math.min(state.filterKey === filterKey ? state.page : 1, pages);
  return {
    shown: pageSlice(items, page, perPage),
    /** Props de `Pagination`. */
    pagination: {
      page,
      pageCount: pages,
      onSelect: (target: number) => setState({ page: target, filterKey }),
    },
  };
}
