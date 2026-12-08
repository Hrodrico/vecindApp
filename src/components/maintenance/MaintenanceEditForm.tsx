"use client";

import { idle, type ResultAction } from "@/components/ui/action-result";
import { SelectField, TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { useResultAction } from "@/components/ui/useNotifyResult";
import type { Option } from "./types";

type Props = {
  requestId: string;
  categories: Option[];
  current: { title: string; description: string; category: string; priority: string };
  /** Recibe `id`, `title`, `description`, `category` y `priority`. */
  action: ResultAction;
};

/** Quien reportó corrige su solicitud mientras siga abierta (el tipo y la vivienda, solo la gestión). */
export function MaintenanceEditForm({ requestId, categories, current, action }: Props) {
  // * Con el éxito el formulario parte de nuevo (cambia su `key`): se notifica al responder.
  const [state, formAction, pending] = useResultAction(action, idle);
  const id = (field: string) => `edit-${requestId}-${field}`;

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="id" value={requestId} />
      <TextField id={id("title")} name="title" label="¿Qué pasa?" required defaultValue={current.title} />
      <div>
        <label htmlFor={id("description")} className="mb-1 block text-sm font-semibold">
          Detalle <span className="font-normal text-muted">(opcional)</span>
        </label>
        <textarea
          id={id("description")}
          name="description"
          rows={3}
          defaultValue={current.description}
          className="w-full rounded-xl border border-border bg-background p-3 text-base"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField id={id("category")} name="category" label="Categoría" defaultValue={current.category}>
          {categories.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
        <SelectField id={id("priority")} name="priority" label="Prioridad" defaultValue={current.priority}>
          <option value="normal">Normal</option>
          <option value="urgent">Urgente</option>
        </SelectField>
      </div>
      <FormMessage state={state} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        {pending ? "Guardando…" : "Guardar cambios"}
      </button>
    </form>
  );
}
