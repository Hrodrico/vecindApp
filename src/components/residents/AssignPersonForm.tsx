"use client";

import { SelectField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import type { Option, ResidentAction, ResidentFormState } from "./types";
import { useResultAction } from "@/components/ui/useNotifyResult";

type Props = {
  unitId: string;
  /** Vecinos activos que quedaron sin vivienda. */
  people: Option[];
  relationOptions: Option[];
  /** Recibe `personId`, `unitId` y `relation`. */
  action: ResidentAction;
};

/** Deja en esta vivienda a un vecino que quedó sin vivienda (ej: se le quitó por error). */
export function AssignPersonForm({ unitId, people, relationOptions, action }: Props) {
  // * Si era el último sin vivienda, este formulario desaparece con el éxito: se notifica al responder.
  const [state, formAction, pending] = useResultAction<ResidentFormState>(action, { status: "idle" });
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="unitId" value={unitId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id={`assign-${unitId}-person`}
          name="personId"
          label="Vecino sin vivienda"
          defaultValue=""
          required
        >
          <option value="" disabled>
            Elige a la persona
          </option>
          {people.map((person) => (
            <option key={person.value} value={person.value}>
              {person.label}
            </option>
          ))}
        </SelectField>
        <SelectField
          id={`assign-${unitId}-relation`}
          name="relation"
          label="Relación con la vivienda"
          defaultValue="owner"
        >
          {relationOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
      </div>
      <FormMessage state={state} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 w-full rounded-full border border-border px-6 font-semibold transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:border-accent not-disabled:hover:bg-accent/15 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        Agregar a esta vivienda
      </button>
    </form>
  );
}
