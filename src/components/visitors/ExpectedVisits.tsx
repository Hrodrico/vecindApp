"use client";

import { useState } from "react";
import { matchesSearch, searchWords } from "@/lib/search";
import { passTitle } from "@/lib/visitor-passes";
import { ChevronDownIcon } from "@/components/ui/icons";
import { SearchField } from "@/components/ui/SearchField";
import type { ExpectedPass } from "./PassNotice";

/** Con más que estas, la lista parte cerrada y lleva buscador: no debe empujar el formulario. */
const SHORT_LIST = 4;

type Props = {
  passes: ExpectedPass[];
  /** Completa el formulario con esa visita. */
  onChoose: (pass: ExpectedPass) => void;
};

/** Las autorizadas para hoy que aún no llegan: sirve si la visita viene sin su QR. */
export function ExpectedVisits({ passes, onChoose }: Props) {
  const [query, setQuery] = useState("");
  if (passes.length === 0) return null;
  const words = searchWords(query);
  const shown = passes.filter((pass) => matchesSearch(pass.searchText, words));
  return (
    <details
      open={passes.length <= SHORT_LIST}
      className="group/expected rounded-2xl border border-border bg-background"
    >
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 font-semibold [&::-webkit-details-marker]:hidden">
        Esperadas hoy <span className="font-normal text-muted">({passes.length})</span>
        <ChevronDownIcon
          aria-hidden
          className="ml-auto h-5 w-5 transition-transform group-open/expected:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      {passes.length > SHORT_LIST && (
        <div className="px-4 pb-3">
          <SearchField
            id="expected-search"
            label="Buscar por vivienda, nombre o patente"
            value={query}
            onChange={setQuery}
          />
        </div>
      )}
      {shown.length > 0 ? (
        <ul aria-label="Esperadas hoy" className="divide-y divide-border border-t border-border">
          {shown.map((pass) => (
            <li key={pass.id}>
              <button
                type="button"
                onClick={() => onChoose(pass)}
                className="flex min-h-14 w-full flex-wrap items-center justify-between gap-x-3 px-4 py-2 text-left transition hover:bg-surface"
              >
                <span className="font-semibold">
                  {pass.unitLabel} · {passTitle(pass)}
                </span>
                <span className="text-sm text-muted">
                  {pass.plateLabel ?? (pass.company ? "Sin patentes" : "Sin vehículo")}
                  {pass.skipCall && " · No llamar"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-t border-border px-4 py-3 text-sm text-muted">Ninguna esperada coincide.</p>
      )}
    </details>
  );
}
