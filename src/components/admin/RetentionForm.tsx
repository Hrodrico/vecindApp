"use client";

import type { ResultAction } from "@/components/ui/action-result";
import { SelectField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { SettingsButton } from "@/components/ui/SettingsButton";
import { useSettingsForm } from "@/components/ui/useSettingsForm";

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
  const { state, form, button } = useSettingsForm(action);

  return (
    <form {...form} className="space-y-4">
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
      <SettingsButton {...button}>Guardar plazos</SettingsButton>
    </form>
  );
}
