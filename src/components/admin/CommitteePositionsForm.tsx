"use client";

import { useActionState } from "react";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { SelectField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { useNotifyResult } from "@/components/ui/useNotifyResult";

type Member = { id: string; name: string; units: string; position?: string };

type Props = {
  members: Member[];
  /** Cargos de la config, ya con su forma en femenino. */
  options: { value: string; label: string }[];
  /** Recibe `position:<id de la persona>` de cada integrante (vacío = sin cargo). */
  action: ResultAction;
};

/** Cargo de cada integrante del comité: así salen en el directorio de Comunidad, en ese orden. */
export function CommitteePositionsForm({ members, options, action }: Props) {
  const [state, formAction, pending] = useActionState(action, idle);
  useNotifyResult(state);

  return (
    <form action={formAction} className="space-y-4 rounded-2xl border border-border p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {members.map((member) => (
          <SelectField
            key={member.id}
            id={`position-${member.id}`}
            name={`position:${member.id}`}
            label={member.name}
            hint={member.units || undefined}
            defaultValue={member.position ?? ""}
          >
            <option value="">Sin cargo</option>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectField>
        ))}
      </div>
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary", "md")} w-full sm:w-auto`}>
        {pending ? "Guardando…" : "Guardar cargos"}
      </button>
    </form>
  );
}
