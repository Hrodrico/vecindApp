"use client";

import { useState } from "react";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { SelectField, TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { useResultAction } from "@/components/ui/useNotifyResult";
import type { Option } from "./types";

type Props = {
  requestId: string;
  /** Estados a los que se puede pasar desde el actual. */
  statusOptions: Option[];
  /** Responsable actual, para no tener que volver a escribirlo. */
  assignee?: string;
  /** Recibe `id`, `status`, `note`, `assignee` y, al resolver, `provider` y `amount`. */
  action: ResultAction;
};

/**
 * Cambio de estado que hace la gestión: tomarla (En progreso), resolverla o descartarla, con una nota
 * que ve quien la reportó. Al resolver se pueden anotar el proveedor y el costo (solo los ve la gestión).
 */
export function MaintenanceStatusForm({ requestId, statusOptions, assignee, action }: Props) {
  // * Con el nuevo estado este formulario se vuelve a crear (otras opciones): se notifica al responder.
  const [state, formAction, pending] = useResultAction(action, idle);
  const [status, setStatus] = useState(statusOptions[0]?.value ?? "");
  const id = (field: string) => `status-${requestId}-${field}`;

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="id" value={requestId} />
      <SelectField
        id={id("status")}
        name="status"
        label="Nuevo estado"
        value={status}
        onChange={(e) => setStatus(e.target.value)}
      >
        {statusOptions.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </SelectField>
      <TextField
        id={id("assignee")}
        name="assignee"
        label={
          <>
            Responsable <span className="font-normal text-muted">(opcional)</span>
          </>
        }
        placeholder="Ej: Conserjería, Comité o el nombre del proveedor"
        defaultValue={assignee}
        autoComplete="off"
      />
      <div>
        <label htmlFor={id("note")} className="mb-1 block text-sm font-semibold">
          Nota para quien la reportó <span className="font-normal text-muted">(opcional)</span>
        </label>
        <textarea
          id={id("note")}
          name="note"
          rows={2}
          maxLength={500}
          className="w-full rounded-xl border border-control bg-background p-3 text-base"
        />
      </div>
      {status === "resolved" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id={id("provider")}
            name="provider"
            label={
              <>
                Proveedor <span className="font-normal text-muted">(opcional)</span>
              </>
            }
            autoComplete="off"
          />
          <TextField
            id={id("amount")}
            name="amount"
            inputMode="numeric"
            label={
              <>
                Costo en pesos <span className="font-normal text-muted">(opcional)</span>
              </>
            }
            placeholder="25.000"
            hint="Solo lo ven el comité y la administración."
            autoComplete="off"
          />
        </div>
      )}
      <FormMessage state={state} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        {pending ? "Guardando…" : "Guardar"}
      </button>
    </form>
  );
}
