"use client";

import type { ResultAction } from "@/components/ui/action-result";
import { FormMessage } from "@/components/ui/FormMessage";
import { SettingsButton } from "@/components/ui/SettingsButton";
import { useSettingsForm } from "@/components/ui/useSettingsForm";

type Option = { value: string; label: string; example: string };

type Props = {
  /** El nombre que usa hoy el condominio. */
  current: string;
  options: Option[];
  /** Recibe `term`. */
  action: ResultAction;
};

/**
 * Cómo llama el condominio al personal de la caseta: conserje o guardia (en Chile, quien hizo el curso OS10 suele
 * preferir que lo llamen guardia). Es elegir un nombre, no encender algo: por eso son dos opciones y no un
 * interruptor. Solo cambia los textos de la app.
 */
export function BoothTermForm({ current, options, action }: Props) {
  const { state, form, button } = useSettingsForm(action);
  return (
    <form {...form} className="space-y-4">
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">¿Cómo llaman al personal de la caseta?</legend>
        <p className="mb-2 text-sm text-muted">
          Cambia los textos de toda la app; los datos y los permisos no cambian.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {options.map((option) => (
            <label
              key={option.value}
              className="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-control px-4 py-3 transition hover:border-accent has-checked:border-primary has-checked:bg-primary/12"
            >
              <input
                type="radio"
                name="term"
                value={option.value}
                defaultChecked={option.value === current}
                className="h-5 w-5 shrink-0 accent-primary"
              />
              <span>
                <span className="block font-semibold">{option.label}</span>
                <span className="block text-sm text-muted">{option.example}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <FormMessage state={state} />
      <SettingsButton {...button}>Guardar nombre</SettingsButton>
    </form>
  );
}
