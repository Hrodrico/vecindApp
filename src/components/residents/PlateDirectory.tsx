"use client";

import { useState } from "react";
import { PAGE_SIZE } from "@/lib/pagination";
import { matchesSearch, searchWords } from "@/lib/search";
import { Pagination } from "@/components/ui/Pagination";
import { SearchField } from "@/components/ui/SearchField";
import { usePagedList } from "@/components/ui/usePagedList";
import type { Option, ResidentAction } from "./types";
import { VehicleList } from "./VehicleList";

export type PlateUnitItem = {
  id: string;
  label: string;
  /** Nombres cortos de quienes viven ahí, ej: "Ana Pérez". */
  names: string[];
  /** `value`: id de la patente; `label`: con guion, ej: "BBCC-12". */
  plates: Option[];
  /** Texto para el buscador, ya normalizado (lib/search). */
  searchText: string;
};

type Props = {
  items: PlateUnitItem[];
  addAction: ResidentAction;
  deleteAction: ResidentAction;
};

/**
 * Patentes por vivienda para el comité: solo la vivienda, el nombre corto de quienes viven ahí y sus
 * patentes, sin RUT, correo ni teléfono. Se busca por casa, nombre o patente.
 */
export function PlateDirectory({ items, addAction, deleteAction }: Props) {
  const [query, setQuery] = useState("");
  const words = searchWords(query);
  const found = items.filter((item) => matchesSearch(item.searchText, words));
  const { shown, pagination } = usePagedList(found, PAGE_SIZE.grid, query);

  return (
    <div className="space-y-4">
      <SearchField id="plate-search" label="Buscar por casa, nombre o patente" value={query} onChange={setQuery} />
      <p aria-live="polite" className="text-sm text-muted">
        {found.length === items.length ? `${items.length} viviendas` : `${found.length} de ${items.length} viviendas`}
      </p>
      {shown.length === 0 ? (
        <p className="text-sm text-muted">Ninguna vivienda coincide con la búsqueda.</p>
      ) : (
        <>
          <ul aria-label="Viviendas" className="grid gap-3 lg:grid-cols-2">
            {shown.map((item) => (
              <li
                key={item.id}
                aria-labelledby={`patentes-${item.id}`}
                className="space-y-3 rounded-2xl border border-border bg-background p-4"
              >
                <div>
                  <h3 id={`patentes-${item.id}`} className="text-lg font-semibold">
                    {item.label}
                  </h3>
                  <p className="text-sm text-muted">{item.names.length ? item.names.join(" · ") : "Sin residentes"}</p>
                </div>
                <VehicleList
                  unitId={item.id}
                  unitLabel={item.label}
                  plates={item.plates}
                  addAction={addAction}
                  deleteAction={deleteAction}
                />
              </li>
            ))}
          </ul>
          <Pagination {...pagination} />
        </>
      )}
    </div>
  );
}
