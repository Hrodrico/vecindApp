"use client";

import { useActionState } from "react";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { SelectField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { useNotifyResult } from "@/components/ui/useNotifyResult";

export type RetentionFormItem = {
  /** Nombre del campo que recibe la acción. */
  name: string;
  label: string;
  /** Qué se borra pasado el plazo. */
  description: string;
  /** Meses elegidos hoy. */
  months: number;
  /** Opciones en meses (ej: 12, 18, 24). */
  options: readonly number[];
};

type Props = {
  items: RetentionFormItem[];
  /** Recibe un campo por cada ítem, con los meses. */
  action: ResultAction;
};

/** Cuánto se guarda cada dato personal antes de borrarse solo. Se guardan todos juntos. */
export function RetentionForm({ items, action }: Props) {
  const [state, formAction, pending] = useActionState(action, idle);
  useNotifyResult(state);

  return (
    <form action={formAction} className="space-y-4">
      <ul className="space-y-3">
        {items.map((item) => (
          <li key={item.name} className="rounded-2xl border border-border bg-background p-4">
            <SelectField
              id={`retention-${item.name}`}
              name={item.name}
              label={item.label}
              hint={item.description}
              defaultValue={String(item.months)}
              required
            >
              {item.options.map((months) => (
                <option key={months} value={String(months)}>
                  {months} meses
                </option>
              ))}
            </SelectField>
          </li>
        ))}
      </ul>
      <FormMessage state={state} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        {pending ? "Guardando…" : "Guardar plazos"}
      </button>
    </form>
  );
}
