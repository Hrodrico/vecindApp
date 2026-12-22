"use client";

import { useState } from "react";
import { PAGE_SIZE } from "@/lib/pagination";
import { matchesSearch, searchWords } from "@/lib/search";
import type { BoothTerm } from "@/lib/booth-terms";
import { EmptyState } from "@/components/ui/EmptyState";
import { PackageIcon } from "@/components/ui/icons";
import { Pagination } from "@/components/ui/Pagination";
import { SearchField } from "@/components/ui/SearchField";
import { usePagedList } from "@/components/ui/usePagedList";
import { ParcelCard, type ParcelOwnerActions, type ParcelStaffActions } from "./ParcelCard";
import type { ParcelItem } from "./types";

type Props = {
  items: ParcelItem[];
  emptyText: string;
  emptyHint?: string;
  staff?: ParcelStaffActions;
  owner?: ParcelOwnerActions;
  /** Con él, muestra el buscador (la lista de la caseta). */
  searchLabel?: string;
  term?: BoothTerm;
};

/** Lista de encomiendas: las de la caseta (con buscador) o las del vecino. */
export function ParcelList({ items, emptyText, emptyHint, staff, owner, searchLabel, term }: Props) {
  const [query, setQuery] = useState("");
  const words = searchWords(query);
  const found = searchLabel ? items.filter((item) => matchesSearch(item.searchText, words)) : items;
  const { shown, pagination } = usePagedList(found, PAGE_SIZE.list, query);

  if (!items.length)
    return <EmptyState size="compact" icon={<PackageIcon />} title={emptyText} description={emptyHint} />;
  return (
    <div className="space-y-3">
      {searchLabel && <SearchField id="buscar-encomienda" label={searchLabel} value={query} onChange={setQuery} />}
      {searchLabel && query && (
        <p aria-live="polite" className="text-sm text-muted">
          {found.length} de {items.length}
        </p>
      )}
      {/* * Una sola columna: cada tarjeta despliega formularios a lo ancho. */}
      {/* * Las tarjetas van juntas: al cambiar de página, el paginador lleva el foco a este bloque. */}
      <div className="space-y-3">
        {shown.map((item) => (
          <ParcelCard key={item.id} item={item} staff={staff} owner={owner} term={term} />
        ))}
      </div>
      <Pagination {...pagination} />
    </div>
  );
}
