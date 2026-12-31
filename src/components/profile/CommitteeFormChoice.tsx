"use client";

import type { ResultAction } from "@/components/ui/action-result";
import { FormMessage } from "@/components/ui/FormMessage";
import { SettingsButton } from "@/components/ui/SettingsButton";
import { useSettingsForm } from "@/components/ui/useSettingsForm";

type Option = { value: string; label: string };

type Props = {
  /** La forma elegida hoy ("male" o "female"); vacío, el nombre neutro. */
  current: string;
  /** Cada forma del cargo y, al final, el nombre neutro (valor vacío). */
  options: Option[];
  /** Recibe `form`. */
  action: ResultAction;
};

/**
 * Cómo aparece el cargo del comité en el directorio ("Presidente", "Presidenta" o "Presidente/a"). Lo elige la propia
 * persona: la app no lo adivina por el nombre. Es elegir un nombre, por eso opciones y un botón para guardar.
 */
export function CommitteeFormChoice({ current, options, action }: Props) {
  const { state, form, button } = useSettingsForm(action);

  return (
    <form {...form} className="space-y-3">
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">Cómo se escribe tu cargo</legend>
        <p className="mb-2 text-sm text-muted">El cargo lo elige la administración.</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {options.map((option) => (
            <label
              key={option.value || "neutral"}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl border border-control px-4 py-2 transition hover:border-accent has-checked:border-primary has-checked:bg-primary/12"
            >
              <input
                type="radio"
                name="form"
                value={option.value}
                defaultChecked={option.value === current}
                className="h-5 w-5 shrink-0 accent-primary"
              />
              <span className="font-semibold">{option.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <FormMessage state={state} />
      <SettingsButton {...button} variant="secondary">
        Guardar
      </SettingsButton>
    </form>
  );
}
