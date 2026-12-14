"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { matchesSearch, normalizeSearch, searchWords } from "@/lib/search";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChevronRightIcon, SearchIcon } from "@/components/ui/icons";
import { SearchField } from "@/components/ui/SearchField";

export type AdminSearchEntry = {
  label: string;
  /** Dónde está, ej: "Configuración › Avisos". También se busca por él. */
  path: string;
  description?: string;
  /** Lo demás por lo que se encuentra (ej: la explicación completa de la opción). */
  keywords?: string;
  /** Otra página o, en esta, el id del elemento ("#modulo-parking"). */
  href: string;
};

type Props = {
  entries: AdminSearchEntry[];
  /** Los paneles de la página: se ocultan mientras se busca. */
  children: ReactNode;
};

/** Primero lo que se llama así, después lo que está en ese menú y al final lo que solo lo menciona. */
export function searchEntries(entries: AdminSearchEntry[], query: string): AdminSearchEntry[] {
  const words = searchWords(query);
  const rank = ({ label, path }: AdminSearchEntry) =>
    matchesSearch(normalizeSearch(label), words)
      ? 0
      : matchesSearch(normalizeSearch(`${path} ${label}`), words)
        ? 1
        : 2;
  return entries
    .filter(({ label, path, description, keywords }) =>
      matchesSearch(normalizeSearch([label, path, description, keywords].join(" ")), words),
    )
    .toSorted((a, b) => rank(a) - rank(b));
}

/** Deja a la vista un elemento de esta página aunque esté en un panel o un desplegable cerrado. */
function reveal(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  for (let parent = target.closest("details"); parent; parent = parent.parentElement?.closest("details") ?? null)
    parent.open = true;
  target.scrollIntoView({ block: "center" });
  // * El foco muestra cuál es; en un interruptor, además, queda listo para tocarlo.
  const control = document.querySelector<HTMLElement>(`[aria-labelledby="${id}"]:is(button, input)`);
  if (!control) target.tabIndex = -1;
  (control ?? target).focus({ preventScroll: true, focusVisible: true } as FocusOptions);
}

/**
 * Buscador de Administración: encuentra una opción por su nombre, por lo que explica o por el menú donde está, y
 * lleva a ella. Busca solo entre lo que ese perfil puede ver.
 */
export function AdminSearch({ entries, children }: Props) {
  const [query, setQuery] = useState("");
  const searching = searchWords(query).length > 0;
  const found = searching ? searchEntries(entries, query) : [];

  return (
    <div className="space-y-6">
      <div role="search">
        <SearchField
          id="buscar-administracion"
          label="Buscar una opción"
          placeholder="Busca una opción, ej: correo"
          value={query}
          onChange={setQuery}
        />
      </div>
      <p aria-live="polite" className="sr-only">
        {searching && (found.length === 1 ? "1 opción" : `${found.length} opciones`)}
      </p>
      {searching &&
        (found.length > 0 ? (
          <ul
            aria-label="Opciones encontradas"
            className="divide-y divide-border rounded-2xl border border-border bg-background"
          >
            {found.map((entry) => (
              <li key={`${entry.path}-${entry.label}`}>
                <Link
                  href={entry.href}
                  onClick={(event) => {
                    if (!entry.href.startsWith("#")) return;
                    event.preventDefault();
                    setQuery("");
                    // * Después de que los paneles vuelven a verse.
                    requestAnimationFrame(() => requestAnimationFrame(() => reveal(entry.href.slice(1))));
                  }}
                  className="flex min-h-14 items-center justify-between gap-3 rounded-2xl p-4 transition hover:bg-accent/15"
                >
                  <span className="min-w-0">
                    <span className="block text-xs text-muted">{entry.path}</span>
                    <span className="block font-semibold">{entry.label}</span>
                    {entry.description && <span className="block text-sm text-muted">{entry.description}</span>}
                  </span>
                  <ChevronRightIcon className="h-5 w-5 shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            size="compact"
            icon={<SearchIcon />}
            title="No encontramos esa opción"
            description="Prueba con otra palabra, ej: avisos, patentes o visitas."
          />
        ))}
      <div hidden={searching} className="space-y-6">
        {children}
      </div>
    </div>
  );
}
