"use client";

import { useActionState, useId, useState } from "react";
import { normalizeSearch, type StayStatus } from "@/lib/visitors";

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
  /** Plazo de la visita que ocupa un estacionamiento de visitas, ej: "Vence en 20 min (18:10)…". */
  stay?: { status: StayStatus; label: string };
  /** Notas de conserjería (ej: "Mayordoma autoriza 2 h más"). */
  notes?: string[];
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
  /** Server Action que recibe `id`, `hours` y `note` y extiende el plazo. Sin ella, no se ofrece. */
  extendAction?: (state: VisitorExitState, formData: FormData) => Promise<VisitorExitState>;
  /** Horas que se pueden sumar al plazo, ej: [{ value: "1", label: "1 h" }]. */
  extendOptions?: { value: string; label: string }[];
  /** Largo máximo de la nota al extender. */
  maxNoteLength?: number;
};

const stayStyles: Record<StayStatus, string> = {
  ok: "text-muted",
  soon: "font-semibold text-accent-text",
  overdue: "font-semibold text-danger",
};

const noAction = async (state: VisitorExitState) => state;

/** Ingresos de visitas: quién vino, a qué vivienda, en qué vehículo y cuándo entró y salió. */
export function VisitorEntryList({ items, emptyText, exitAction, searchLabel, extendAction, extendOptions = [], maxNoteLength = 200 }: Props) {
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
                {item.stay && (
                  <p className={`text-sm ${stayStyles[item.stay.status]}`} data-stay={item.stay.status}>
                    {item.stay.label}
                  </p>
                )}
                {item.notes?.map((note, index) => (
                  <p key={index} className="text-sm text-muted">
                    Nota: {note}
                  </p>
                ))}
                {extendAction && item.stay && extendOptions.length > 0 && (
                  <ExtendStayForm id={item.id} name={item.name} action={extendAction} options={extendOptions} maxNoteLength={maxNoteLength} />
                )}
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

type ExtendProps = {
  id: string;
  name: string;
  action: (state: VisitorExitState, formData: FormData) => Promise<VisitorExitState>;
  options: { value: string; label: string }[];
  maxNoteLength: number;
};

/** Extender el plazo de una visita: cuántas horas y una nota opcional (ej: quién lo autorizó). */
function ExtendStayForm({ id, name, action, options, maxNoteLength }: ExtendProps) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  const fieldId = useId();

  return (
    <details className="mt-2">
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary underline">
        Extender plazo
      </summary>
      <form action={formAction} className="mt-2 space-y-3" aria-label={`Extender el plazo de ${name}`}>
        <input type="hidden" name="id" value={id} />
        <div className="flex flex-wrap gap-3">
          <div>
            <label htmlFor={`${fieldId}-hours`} className="mb-1 block text-sm font-semibold">
              Horas
            </label>
            <select
              id={`${fieldId}-hours`}
              name="hours"
              defaultValue={options[0]?.value}
              className="h-11 rounded-xl border border-border bg-background px-3 text-base"
            >
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-48 flex-1">
            <label htmlFor={`${fieldId}-note`} className="mb-1 block text-sm font-semibold">
              Nota <span className="font-normal text-muted">(opcional)</span>
            </label>
            <input
              id={`${fieldId}-note`}
              name="note"
              maxLength={maxNoteLength}
              autoComplete="off"
              placeholder="Ej: la administración autoriza 2 h más"
              className="h-11 w-full rounded-xl border border-border bg-background px-3 text-base"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90 active:scale-95 disabled:opacity-50 motion-reduce:active:scale-100"
        >
          {pending ? "Extendiendo…" : "Extender"}
        </button>
        <div aria-live="polite">
          {state.status !== "idle" && (
            <p role={state.status === "error" ? "alert" : "status"} className={`text-sm font-semibold ${state.status === "error" ? "text-danger" : "text-primary"}`}>
              {state.message}
            </p>
          )}
        </div>
      </form>
    </details>
  );
}
