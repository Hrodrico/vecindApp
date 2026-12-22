"use client";

import Link from "next/link";
import { ChevronRightIcon } from "@/components/ui/icons";
import { useState } from "react";
import { PAGE_SIZE } from "@/lib/pagination";
import { matchesSearch, searchWords } from "@/lib/search";
import { Pagination } from "@/components/ui/Pagination";
import { SearchField } from "@/components/ui/SearchField";
import { usePagedList } from "@/components/ui/usePagedList";
import { BlockedChip } from "./BlockedChip";
import { ExteriorChip } from "./ExteriorChip";

export type NeighborPersonItem = {
  id: string;
  name: string;
  /** Ej: "Arrendatario". */
  relationLabel: string;
  /** Solo si no es vecino, ej: "Comité". */
  roleLabel?: string;
  /** Correo y teléfono, ej: "ana@correo.cl · 9 1234 5678". */
  contact?: string;
  /** Bloqueada por el super administrador (solo él lo ve). */
  blocked?: boolean;
};

export type NeighborUnitItem = {
  id: string;
  label: string;
  /** Página de la vivienda (editar personas y patentes). */
  href: string;
  rented: boolean;
  /** Da a la calle (no al pasaje del condominio). */
  exterior?: boolean;
  /** Todas sus personas activas están bloqueadas (el bloqueo es de cada persona, no de la casa). */
  blocked?: boolean;
  people: NeighborPersonItem[];
  /** Patentes ya formateadas, ej: "BBCC-12". */
  plates: string[];
  /** Texto para el buscador, ya normalizado (lib/search). */
  searchText: string;
};

type Props = { items: NeighborUnitItem[] };

/**
 * Vecinos por vivienda: quiénes viven, su relación con la casa, contacto y patentes. Las arrendadas se
 * marcan y se pueden filtrar: son las que más cambian de residentes, patentes y visitas frecuentes.
 */
export function NeighborDirectory({ items }: Props) {
  const [query, setQuery] = useState("");
  const [onlyRented, setOnlyRented] = useState(false);
  const words = searchWords(query);
  const found = items.filter((item) => (!onlyRented || item.rented) && matchesSearch(item.searchText, words));
  const { shown, pagination } = usePagedList(found, PAGE_SIZE.grid, `${onlyRented}|${query}`);
  const rentedCount = items.filter((item) => item.rented).length;

  return (
    <div className="space-y-4">
      <SearchField
        id="neighbor-search"
        label="Buscar por casa, nombre, correo o patente"
        value={query}
        onChange={setQuery}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
          <input
            type="checkbox"
            checked={onlyRented}
            onChange={(event) => setOnlyRented(event.target.checked)}
            className="h-5 w-5 accent-primary"
          />
          Solo arrendadas ({rentedCount})
        </label>
        <p aria-live="polite" className="text-sm text-muted">
          {found.length === items.length ? `${items.length} viviendas` : `${found.length} de ${items.length} viviendas`}
        </p>
      </div>

      {shown.length === 0 ? (
        <p className="text-sm text-muted">Ninguna vivienda coincide con la búsqueda.</p>
      ) : (
        <>
          <ul aria-label="Viviendas" className="grid gap-3 lg:grid-cols-2">
            {shown.map((item) => (
              <li
                key={item.id}
                className="relative space-y-3 rounded-2xl border border-border bg-background p-4 transition focus-within:ring-2 focus-within:ring-primary hover:border-accent"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* * Toda la tarjeta lleva a la vivienda: el enlace del título la cubre (como las filas de Administración). */}
                    <h3 className="text-lg font-semibold">
                      <Link
                        href={item.href}
                        aria-label={`Editar ${item.label}`}
                        className="after:absolute after:inset-0 focus-visible:outline-none"
                      >
                        {item.label}
                      </Link>
                    </h3>
                    {item.rented && (
                      <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">
                        Arrendada
                      </span>
                    )}
                    {item.exterior && <ExteriorChip size="xs" />}
                    {item.blocked && <BlockedChip variant="unit" />}
                  </div>
                  <ChevronRightIcon aria-hidden className="mt-1 h-5 w-5 shrink-0 text-muted" />
                </div>

                {item.people.length ? (
                  <ul aria-label={`Personas de ${item.label}`} className="space-y-2">
                    {item.people.map((person) => (
                      <li key={person.id} className="text-sm">
                        <p>
                          <span className="font-semibold">{person.name}</span>
                          <span className="text-muted"> · {person.relationLabel}</span>
                          {/* * Un espacio y no un margen: si el chip baja de línea, queda alineado al borde. */}{" "}
                          {person.roleLabel && (
                            <span className="inline-block rounded-full bg-surface px-2 py-0.5 text-xs font-semibold whitespace-nowrap">
                              {person.roleLabel}
                            </span>
                          )}
                          {person.blocked && <BlockedChip className="ml-2" />}
                        </p>
                        {person.contact && <p className="break-all text-muted">{person.contact}</p>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted">Sin personas registradas.</p>
                )}

                {item.plates.length > 0 && (
                  <ul aria-label={`Patentes de ${item.label}`} className="flex flex-wrap gap-2">
                    {item.plates.map((plate) => (
                      <li
                        key={plate}
                        className="rounded-lg border border-border px-2 py-1 font-mono text-sm font-semibold"
                      >
                        {plate}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
          <Pagination {...pagination} />
        </>
      )}
    </div>
  );
}
