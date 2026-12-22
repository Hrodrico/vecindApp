"use client";

import { useState } from "react";
import { PAGE_SIZE } from "@/lib/pagination";
import { matchesSearch, searchWords } from "@/lib/search";
import { Pagination } from "@/components/ui/Pagination";
import { SearchField } from "@/components/ui/SearchField";
import { usePagedList } from "@/components/ui/usePagedList";
import type { ResultAction } from "@/components/ui/action-result";
import { FrequentVisitorCard, type FrequentVisitorItem } from "./FrequentVisitorCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { UsersIcon } from "@/components/ui/icons";

type Props = {
  /** Cada visita con su texto buscable (nombre, vivienda, documento y patentes, sin tildes). */
  items: (FrequentVisitorItem & { searchText: string })[];
  emptyText: string;
  /** Solo la administración: dar de baja y quitar patentes. Conserjería solo lee. */
  removeAction?: ResultAction;
  removePlateAction?: ResultAction;
  maxPlates: number;
  maxNoteLength: number;
};

/**
 * Libro de visitas frecuentes de todo el condominio, con buscador: conserjería ve si quien llega puede
 * entrar sin anunciarse (por nombre, RUT, patente o vivienda).
 */
export function FrequentVisitorBook({
  items,
  emptyText,
  removeAction,
  removePlateAction,
  maxPlates,
  maxNoteLength,
}: Props) {
  const [query, setQuery] = useState("");
  const words = searchWords(query);
  const found = items.filter((item) => matchesSearch(item.searchText, words));
  const { shown, pagination } = usePagedList(found, PAGE_SIZE.list, query);

  if (!items.length) return <EmptyState size="compact" icon={<UsersIcon />} title={emptyText} />;
  return (
    <div className="space-y-3">
      <SearchField
        id="buscar-frecuentes"
        label="Buscar por nombre, RUT, patente o vivienda"
        value={query}
        onChange={setQuery}
      />
      <p aria-live="polite" className="text-sm text-muted">
        {found.length === items.length ? `${items.length} en el libro` : `${found.length} de ${items.length}`}
      </p>
      {/* * Las tarjetas van juntas: al cambiar de página, el paginador lleva el foco a este bloque. */}
      <div className="space-y-3">
        {shown.map((item) => (
          <FrequentVisitorCard
            key={item.id}
            item={item}
            removeAction={removeAction}
            removePlateAction={removePlateAction}
            maxPlates={maxPlates}
            maxNoteLength={maxNoteLength}
          />
        ))}
      </div>
      <Pagination {...pagination} />
    </div>
  );
}
