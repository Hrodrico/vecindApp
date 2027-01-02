"use client";

import type { WorkInsurance } from "@/types/content";
import type { ResultAction } from "@/components/ui/action-result";
import { FormMessage } from "@/components/ui/FormMessage";
import { controlClass } from "@/components/ui/FormField";
import { SettingsButton } from "@/components/ui/SettingsButton";
import { useSettingsForm } from "@/components/ui/useSettingsForm";

type Props = {
  current: WorkInsurance;
  /** Recibe `name`, `emergency` y `phone`. */
  action: ResultAction;
};

const fields = [
  { name: "name", label: "Mutual", maxLength: 80, tel: false },
  { name: "emergency", label: "Emergencias", maxLength: 30, tel: true },
  { name: "phone", label: "Teléfono", maxLength: 30, tel: true },
] as const;

/** La mutual del personal, para la ficha completa. Todo es opcional: lo vacío no aparece en la ficha. */
export function WorkInsuranceForm({ current, action }: Props) {
  const { state, form, button } = useSettingsForm(action);
  return (
    <form {...form} className="space-y-4">
      <div className="grid gap-3 *:min-w-0 sm:grid-cols-3">
        {fields.map(({ name, label, maxLength, tel }) => (
          <div key={name}>
            <label htmlFor={`work-insurance-${name}`} className="mb-1 block text-sm font-semibold">
              {label}
            </label>
            <input
              id={`work-insurance-${name}`}
              name={name}
              type={tel ? "tel" : "text"}
              maxLength={maxLength}
              defaultValue={current[name] ?? ""}
              autoComplete="off"
              className={controlClass()}
            />
          </div>
        ))}
      </div>
      <FormMessage state={state} />
      <SettingsButton {...button}>Guardar mutual</SettingsButton>
    </form>
  );
}
