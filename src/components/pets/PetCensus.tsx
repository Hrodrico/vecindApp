"use client";

import { useState } from "react";
import { matchesSearch, searchWords } from "@/lib/search";
import { EmptyState } from "@/components/ui/EmptyState";
import { PawIcon } from "@/components/ui/icons";
import { SearchField } from "@/components/ui/SearchField";
import { PetCard, type PetCardItem } from "./PetCard";

type Props = {
  /** Cada mascota con su texto buscable (nombre, tipo, raza, color, chip y vivienda). */
  items: (PetCardItem & { searchText: string })[];
};

/**
 * Censo de todo el condominio, con buscador: la caseta reconoce una mascota que anda suelta por su nombre, color,
 * chip o vivienda. Las perdidas van primero.
 */
export function PetCensus({ items }: Props) {
  const [query, setQuery] = useState("");
  const words = searchWords(query);
  const shown = items.filter((item) => matchesSearch(item.searchText, words));

  if (!items.length)
    return (
      <EmptyState
        size="compact"
        icon={<PawIcon />}
        title="Aún no hay mascotas en el censo"
        description="Las registran los titulares de cada vivienda."
      />
    );
  return (
    <div className="space-y-3">
      <SearchField
        id="buscar-mascotas"
        label="Buscar por nombre, tipo, color, chip o vivienda"
        value={query}
        onChange={setQuery}
      />
      <p aria-live="polite" className="text-sm text-muted">
        {shown.length === items.length ? `${items.length} en el censo` : `${shown.length} de ${items.length}`}
      </p>
      {shown.length ? (
        <ul aria-label="Censo de mascotas" className="grid gap-3 sm:grid-cols-2">
          {shown.map((item) => (
            <li key={item.id}>
              <PetCard pet={item} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState size="compact" icon={<PawIcon />} title="Ninguna mascota calza con la búsqueda" />
      )}
    </div>
  );
}
