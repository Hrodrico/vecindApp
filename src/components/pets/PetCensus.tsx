"use client";

import { useState } from "react";
import type { PetSpecies } from "@/types/content";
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
  items: (PetCardItem & { searchText: string; exterior: boolean; species: PetSpecies })[];
  /** Con qué tipo parte filtrado (ej: al buscar la del aviso de un vecino). */
  initialKind?: Kind;
};

export type Kind = "all" | "dog" | "cat" | "rest";

const kinds: { key: Kind; label: string }[] = [
  { key: "all", label: "Todas" },
  { key: "dog", label: "Perros" },
  { key: "cat", label: "Gatos" },
  { key: "rest", label: "Otras" },
];

const kindOf = (species: PetSpecies): Kind => (species === "dog" || species === "cat" ? species : "rest");

type Location = "all" | "interior" | "exterior";

const locations: { key: Location; label: string }[] = [
  { key: "all", label: "Todas" },
  { key: "interior", label: "Interiores" },
  { key: "exterior", label: "Exteriores" },
];

/**
 * Censo de todo el condominio, con buscador: la caseta reconoce una mascota que anda suelta por su nombre, color
 * o vivienda, o elige el tipo y compara las fotos (ej: gatos parecidos). Las perdidas van primero. Si el condominio marcó casas exteriores (dan a la calle), se filtran
 * por casas: las de las interiores andan dentro del condominio.
 */
export function PetCensus({ items, initialKind = "all" }: Props) {
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState<Location>("all");
  const [kind, setKind] = useState<Kind>(initialKind);
  const words = searchWords(query);
  // * Sin casas de los dos tipos, el filtro no separa nada: no se muestra.
  const hasBoth = items.some((item) => item.exterior) && items.some((item) => !item.exterior);
  const shownKinds = kinds.filter(({ key }) => key === "all" || items.some((item) => kindOf(item.species) === key));
  const found = items.filter(
    (item) =>
      (kind === "all" || kindOf(item.species) === kind) &&
      (location === "all" || item.exterior === (location === "exterior")) &&
      matchesPetSearch(item.searchText, words),
  );
  const { shown, pagination } = usePagedList(found, PAGE_SIZE.grid, `${kind}|${location}|${query}`);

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
      {shownKinds.length > 2 && (
        <ChipFilter name="Tipo" label="Filtrar por tipo" options={shownKinds} value={kind} onChange={setKind} />
      )}
      {hasBoth && (
        <ChipFilter
          name="Casas"
          label="Filtrar por casas"
          options={locations}
          value={location}
          onChange={setLocation}
        />
      )}
      <p aria-live="polite" className="text-sm text-muted">
        {found.length === items.length ? `${items.length} en el censo` : `${found.length} de ${items.length}`}
      </p>
      {shown.length ? (
        <>
          <ul aria-label="Censo de mascotas" className="grid gap-3 sm:grid-cols-2">
            {shown.map((item) => (
              <li key={item.id} className="min-w-0">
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

function ChipFilter<T extends string>({
  name,
  label,
  options,
  value,
  onChange,
}: {
  name: string;
  label: string;
  options: { key: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex items-start gap-2">
      <span aria-hidden className={`${filterLabelClass} w-14`}>
        {name}
      </span>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={value === option.key}
            onClick={() => onChange(option.key)}
            className={filterChipClass(value === option.key)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
