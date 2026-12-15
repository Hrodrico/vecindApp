"use client";

import { useActionState, useId, useState } from "react";
import { matchesSearch, searchWords } from "@/lib/search";
import type { StayStatus } from "@/lib/visitors";
import { FormMessage } from "@/components/ui/FormMessage";
import { ClosingDetails } from "@/components/ui/CloseOnSuccess";
import { SearchField } from "@/components/ui/SearchField";
import type { ActionResult } from "@/components/ui/action-result";
import { ClearableInput } from "@/components/ui/ClearableInput";
import { Select } from "@/components/ui/Select";
import { EmptyState } from "@/components/ui/EmptyState";
import { BadgeIcon, ClockIcon, SearchIcon } from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/button-styles";

export type VisitorEntryItem = {
  id: string;
  /** Nombre y apellido o, si entró sin identificar, cómo reconocerlo (ej: "Rappi, bicicleta roja"). */
  name: string;
  kindLabel: string;
  /** Repartidor o transporte registrado sin nombre ni documento. */
  unidentified?: boolean;
  /** Visita frecuente de la vivienda: entró sin que conserjería la anunciara. */
  frequent?: boolean;
  /** La vivienda la autorizó antes (acceso previo). */
  authorized?: boolean;
  unitLabel: string;
  /** Ej: "ABCD12 · Estacionamiento 7". */
  vehicleLabel: string;
  /** Ej: "Entró hoy a las 10:15". */
  enteredLabel: string;
  exitedLabel?: string;
  /** Solo para el personal, ej: "RUT 12.345.678-5": el vecino no necesita el RUT de sus visitas. */
  rutLabel?: string;
  /** Texto para el buscador (nombre, vivienda, patente y RUT), ya normalizado con `normalizeSearch` (lib/search). */
  searchText?: string;
  /** Plazo de la visita que ocupa un estacionamiento de visitas, ej: "Vence en 20 min (18:10)…". */
  stay?: { status: StayStatus; label: string };
  /** Notas de conserjería (ej: "Mayordoma autoriza 2 h más"). */
  notes?: string[];
  /** Conserje de turno que registró el ingreso y la salida (solo el personal). */
  conciergeLabel?: string;
};

/** Resultado de registrar una salida o extender un plazo (ver `ActionResult`). */
export type VisitorExitState = ActionResult;

type Props = {
  items: VisitorEntryItem[];
  emptyText: string;
  /** Detalle bajo el título del vacío (qué pasará o qué puede hacer la persona). */
  emptyHint?: string;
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
  /**
   * Vista del vecino: todas son de su vivienda (no se repite en cada fila) y las que siguen dentro lo dicen con
   * una etiqueta, porque no tiene la sección "Dentro del condominio" de conserjería.
   */
  ownUnit?: boolean;
};

const stayStyles: Record<StayStatus, string> = {
  ok: "text-muted",
  soon: "font-semibold text-accent-text",
  overdue: "font-semibold text-danger",
};

const noAction = async (state: VisitorExitState) => state;

/** Ingresos de visitas: quién vino, a qué vivienda, en qué vehículo y cuándo entró y salió. */
export function VisitorEntryList({
  items,
  emptyText,
  emptyHint,
  exitAction,
  searchLabel,
  extendAction,
  extendOptions = [],
  maxNoteLength = 200,
  ownUnit = false,
}: Props) {
  const [state, formAction, pending] = useActionState(exitAction ?? noAction, { status: "idle" });
  const [query, setQuery] = useState("");
  const words = searchWords(query);
  const shown = items.filter((item) => matchesSearch(item.searchText, words));

  return (
    <div className="space-y-3">
      <FormMessage state={state} variant="boxed" />

      {searchLabel && items.length > 0 && (
        <SearchField id="visitor-search" label={searchLabel} value={query} onChange={setQuery} />
      )}

      {shown.length === 0 ? (
        items.length === 0 ? (
          <EmptyState size="compact" icon={<BadgeIcon />} title={emptyText} description={emptyHint} />
        ) : (
          <EmptyState
            size="compact"
            icon={<SearchIcon />}
            title="Ninguna visita coincide con la búsqueda"
            description="Revisa la patente, el nombre o el RUT, o busca con menos palabras."
          />
        )
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-background">
          {shown.map((item) => (
            <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-semibold">
                  {ownUnit ? item.name : `${item.name} · ${item.unitLabel}`}
                  {ownUnit && !item.exitedLabel && (
                    <span className="ml-2 rounded-full bg-primary/12 px-2 py-0.5 text-xs font-semibold text-primary">
                      Dentro
                    </span>
                  )}
                </p>
                <p className="text-sm">
                  {item.kindLabel}
                  {item.unidentified && (
                    <span className="ml-2 rounded-full bg-surface px-2 py-0.5 text-xs font-semibold">
                      Sin identificar
                    </span>
                  )}
                  {item.frequent && (
                    <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">
                      Frecuente
                    </span>
                  )}
                  {item.authorized && (
                    <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">
                      Autorizada
                    </span>
                  )}
                  {item.rutLabel && <span className="text-muted"> · {item.rutLabel}</span>}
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
                {item.conciergeLabel && (
                  <p className="text-sm text-muted" data-concierge>
                    {item.conciergeLabel}
                  </p>
                )}
                {item.notes?.map((note, index) => (
                  <p key={index} className="text-sm text-muted">
                    Nota: {note}
                  </p>
                ))}
                {extendAction && item.stay && extendOptions.length > 0 && (
                  <ExtendStayForm
                    id={item.id}
                    name={item.name}
                    action={extendAction}
                    options={extendOptions}
                    maxNoteLength={maxNoteLength}
                  />
                )}
              </div>
              {exitAction && !item.exitedLabel && (
                <form action={formAction}>
                  <input type="hidden" name="id" value={item.id} />
                  <button
                    type="submit"
                    disabled={pending}
                    aria-label={`Registrar salida de ${item.name}`}
                    className={buttonClass("secondary", "sm")}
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
    <ClosingDetails className="mt-2">
      <summary
        className={`${buttonClass("secondary", "sm")} w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
      >
        <ClockIcon aria-hidden className="h-4 w-4 text-primary" />
        Extender plazo
      </summary>
      <form action={formAction} className="mt-2 space-y-3" aria-label={`Extender el plazo de ${name}`}>
        <input type="hidden" name="id" value={id} />
        <div className="flex flex-wrap gap-3">
          <div>
            <label htmlFor={`${fieldId}-hours`} className="mb-1 block text-sm font-semibold">
              Horas
            </label>
            <Select
              id={`${fieldId}-hours`}
              name="hours"
              defaultValue={options[0]?.value}
              wrapperClassName="inline-block"
              className="h-11 rounded-xl border border-border bg-background px-3 text-base"
            >
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-48 flex-1">
            <label htmlFor={`${fieldId}-note`} className="mb-1 block text-sm font-semibold">
              Nota <span className="font-normal text-muted">(opcional)</span>
            </label>
            <ClearableInput
              id={`${fieldId}-note`}
              clearLabel="Borrar la nota"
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
          className="min-h-11 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none"
        >
          {pending ? "Extendiendo…" : "Extender"}
        </button>
        <FormMessage state={state} small />
      </form>
    </ClosingDetails>
  );
}
