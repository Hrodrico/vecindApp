"use client";

import { useState } from "react";
import { matchesSearch, searchWords } from "@/lib/search";
import type { BoothTerm } from "@/lib/booth-terms";
import { EmptyState } from "@/components/ui/EmptyState";
import { PackageIcon } from "@/components/ui/icons";
import { SearchField } from "@/components/ui/SearchField";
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
  const shown = searchLabel ? items.filter((item) => matchesSearch(item.searchText, words)) : items;

  if (!items.length)
    return <EmptyState size="compact" icon={<PackageIcon />} title={emptyText} description={emptyHint} />;
  return (
    <div className="space-y-3">
      {searchLabel && <SearchField id="buscar-encomienda" label={searchLabel} value={query} onChange={setQuery} />}
      {searchLabel && query && (
        <p aria-live="polite" className="text-sm text-muted">
          {shown.length} de {items.length}
        </p>
      )}
      {/* * Una sola columna: cada tarjeta despliega formularios a lo ancho. */}
      {shown.map((item) => (
        <ParcelCard key={item.id} item={item} staff={staff} owner={owner} term={term} />
      ))}
    </div>
  );
}
