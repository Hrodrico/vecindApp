"use client";

import { useActionState, useState } from "react";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { SelectField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import type { Option } from "./types";

type Props = {
  requestId: string;
  categories: Option[];
  /** Todas las viviendas: la gestión puede corregir a cuál corresponde. */
  units: Option[];
  current: { category: string; priority: string; scope: string; unitId?: string };
  /** Recibe `id`, `category`, `priority`, `scope` y `unitId`. */
  action: ResultAction;
};

/** La gestión corrige categoría, prioridad o tipo (ej: alguien reportó como común algo de su casa). */
export function MaintenanceDetailsForm({ requestId, categories, units, current, action }: Props) {
  const [state, formAction, pending] = useActionState(action, idle);
  const [scope, setScope] = useState(current.scope);
  const id = (field: string) => `details-${requestId}-${field}`;

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="id" value={requestId} />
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
        <SelectField
          id={id("scope")}
          name="scope"
          label="Tipo"
          value={scope}
          onChange={(e) => setScope(e.target.value)}
        >
          <option value="common">Espacio común (la ve todo el condominio)</option>
          <option value="unit">Vivienda (la ven la vivienda y la gestión)</option>
        </SelectField>
        {scope === "unit" && (
          <SelectField id={id("unit")} name="unitId" label="Vivienda" defaultValue={current.unitId ?? ""}>
            <option value="" disabled>
              Elige la vivienda
            </option>
            {units.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectField>
        )}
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
