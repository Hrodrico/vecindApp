"use client";

import { useActionState, useState } from "react";
import { normalizeSearch } from "@/lib/visitors";

export type VisitorEntryItem = {
  id: string;
  /** Nombre y apellido. */
  name: string;
  kindLabel: string;
  unitLabel: string;
  /** Ej: "ABCD12 · Estacionamiento 7". */
  vehicleLabel: string;
  /** Ej: "Entró hoy a las 10:15". */
  enteredLabel: string;
  exitedLabel?: string;
  /** Solo para el personal: el vecino no necesita el RUT de sus visitas. */
  rutLabel?: string;
  /** Texto para el buscador (nombre, vivienda, patente y RUT), ya normalizado con `normalizeSearch`. */
  searchText?: string;
};

export type VisitorExitState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "success"; message: string };

type Props = {
  items: VisitorEntryItem[];
  emptyText: string;
  /** Server Action que recibe `id` y registra la salida. Sin ella, la lista es solo de lectura. */
  exitAction?: (state: VisitorExitState, formData: FormData) => Promise<VisitorExitState>;
  /** Nombre del buscador sobre la lista (ej: para registrar una salida rápido). Sin él, no hay buscador. */
  searchLabel?: string;
};

const noAction = async (state: VisitorExitState) => state;

/** Ingresos de visitas: quién vino, a qué vivienda, en qué vehículo y cuándo entró y salió. */
export function VisitorEntryList({ items, emptyText, exitAction, searchLabel }: Props) {
  const [state, formAction, pending] = useActionState(exitAction ?? noAction, { status: "idle" });
  const [query, setQuery] = useState("");
  const words = normalizeSearch(query).replace(/[.-]/g, "").split(" ").filter(Boolean);
  const shown = words.length ? items.filter((item) => words.every((word) => item.searchText?.includes(word))) : items;

  return (
    <div className="space-y-3">
      <div aria-live="polite">
        {state.status !== "idle" && (
          <p
            role={state.status === "error" ? "alert" : "status"}
            className={`rounded-2xl border p-3 text-sm font-semibold ${state.status === "error" ? "border-border text-foreground" : "border-primary text-primary"}`}
          >
            {state.message}
          </p>
        )}
      </div>

      {searchLabel && items.length > 0 && (
        <div>
          <label htmlFor="visitor-search" className="sr-only">
            {searchLabel}
          </label>
          <input
            id="visitor-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchLabel}
            autoComplete="off"
            className="h-12 w-full rounded-xl border border-border bg-background px-3 text-base"
          />
        </div>
      )}

      {shown.length === 0 ? (
        <p className="text-sm text-muted">{items.length === 0 ? emptyText : "Ninguna visita coincide con la búsqueda."}</p>
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-background">
          {shown.map((item) => (
            <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-semibold">
                  {item.name} · {item.unitLabel}
                </p>
                <p className="text-sm">
                  {item.kindLabel}
                  {item.rutLabel && <span className="text-muted"> · RUT {item.rutLabel}</span>}
                </p>
                <p className="text-sm">{item.vehicleLabel}</p>
                <p className="text-sm text-muted">
                  {item.enteredLabel}
                  {item.exitedLabel && ` · ${item.exitedLabel}`}
                </p>
              </div>
              {exitAction && !item.exitedLabel && (
                <form action={formAction}>
                  <input type="hidden" name="id" value={item.id} />
                  <button
                    type="submit"
                    disabled={pending}
                    aria-label={`Registrar salida de ${item.name}`}
                    className="min-h-11 rounded-full border border-border px-4 text-sm font-semibold transition hover:bg-surface active:scale-95 motion-reduce:active:scale-100 disabled:opacity-50"
                  >
                    Registrar salida
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
