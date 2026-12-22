"use client";

import { useState } from "react";
import { PAGE_SIZE } from "@/lib/pagination";
import { matchesPetSearch } from "@/lib/pets";
import { searchWords } from "@/lib/search";
import { EmptyState } from "@/components/ui/EmptyState";
import { filterChipClass, filterLabelClass } from "@/components/ui/filter-styles";
import { PawIcon } from "@/components/ui/icons";
import { Pagination } from "@/components/ui/Pagination";
import { SearchField } from "@/components/ui/SearchField";
import { usePagedList } from "@/components/ui/usePagedList";
import { PetCard, type PetCardItem } from "./PetCard";

type Props = {
  /** Cada mascota con su texto buscable (nombre, tipo, raza, color y vivienda) y si su casa da a la calle. */
  items: (PetCardItem & { searchText: string; exterior: boolean })[];
};

type Location = "all" | "interior" | "exterior";

const locations: { key: Location; label: string }[] = [
  { key: "all", label: "Todas" },
  { key: "interior", label: "Interiores" },
  { key: "exterior", label: "Exteriores" },
];

/**
 * Censo de todo el condominio, con buscador: la caseta reconoce una mascota que anda suelta por su nombre, color
 * o vivienda. Las perdidas van primero. Si el condominio marcó casas exteriores (dan a la calle), se filtran
 * por casas: las de las interiores andan dentro del condominio.
 */
export function PetCensus({ items }: Props) {
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState<Location>("all");
  const words = searchWords(query);
  // * Sin casas de los dos tipos, el filtro no separa nada: no se muestra.
  const hasBoth = items.some((item) => item.exterior) && items.some((item) => !item.exterior);
  const found = items.filter(
    (item) =>
      (location === "all" || item.exterior === (location === "exterior")) && matchesPetSearch(item.searchText, words),
  );
  const { shown, pagination } = usePagedList(found, PAGE_SIZE.grid, `${location}|${query}`);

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
        label="Buscar por nombre, tipo, color o vivienda"
        value={query}
        onChange={setQuery}
      />
      {hasBoth && (
        <div role="group" aria-label="Filtrar por casas" className="flex items-start gap-2">
          <span aria-hidden className={`${filterLabelClass} w-14`}>
            Casas
          </span>
          <div className="flex flex-wrap gap-2">
            {locations.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                aria-pressed={location === key}
                onClick={() => setLocation(key)}
                className={filterChipClass(location === key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      <p aria-live="polite" className="text-sm text-muted">
        {found.length === items.length ? `${items.length} en el censo` : `${found.length} de ${items.length}`}
      </p>
      {shown.length ? (
        <>
          <ul aria-label="Censo de mascotas" className="grid gap-3 sm:grid-cols-2">
            {shown.map((item) => (
              <li key={item.id}>
                <PetCard pet={item} />
              </li>
            ))}
          </ul>
          <Pagination {...pagination} />
        </>
      ) : (
        <EmptyState size="compact" icon={<PawIcon />} title="Ninguna mascota calza con la búsqueda" />
      )}
    </div>
  );
}
