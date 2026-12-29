"use client";

import type { ResultAction } from "@/components/ui/action-result";
import { FormMessage } from "@/components/ui/FormMessage";
import { SettingsButton } from "@/components/ui/SettingsButton";
import { useSettingsForm } from "@/components/ui/useSettingsForm";
import { TextField } from "@/components/ui/FormField";

type Props = {
  limit: number;
  /** Recibe `limit`. */
  action: ResultAction;
};

/** Cuántas visitas frecuentes (pendientes y aprobadas) puede tener cada vivienda. */
export function FrequentLimitForm({ limit, action }: Props) {
  const { state, form, button } = useSettingsForm(action);
  return (
    <form {...form} className="flex flex-wrap items-end gap-3">
      <TextField
        id="frequent-limit"
        name="limit"
        type="number"
        inputMode="numeric"
        min={1}
        max={50}
        label="Máximo por vivienda"
        defaultValue={String(limit)}
        className="w-40"
        required
      />
      <SettingsButton {...button} className="">
        Guardar
      </SettingsButton>
      <div className="basis-full">
        <FormMessage state={state} />
      </div>
    </form>
  );
}
