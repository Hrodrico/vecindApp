"use client";

import { useState } from "react";
import { petReminderSpecies, petReminderText, type PetReminderSpecies } from "@/lib/pet-reports";
import type { ResultAction } from "@/components/ui/action-result";
import { ActionForm } from "@/components/ui/ActionForm";
import { buttonClass } from "@/components/ui/button-styles";
import { SelectField } from "@/components/ui/FormField";

/** Recordatorio general por fecas, cuando no se sabe de quién son: va a todas las casas con esa mascota. */
export function PetReminderForm({ action }: { /** Recibe `species`. */ action: ResultAction }) {
  const [species, setSpecies] = useState<PetReminderSpecies>("cat");
  const { title, body } = petReminderText(species);
  return (
    <ActionForm action={action} className="space-y-4">
      <div className="space-y-4">
        <p className="text-sm text-muted">
          Para cuando aparecen fecas y no se sabe de quién son. No nombra a nadie y se envía como máximo una vez por
          semana.
        </p>
        <SelectField
          id="reminder-species"
          name="species"
          label="¿A quiénes?"
          value={species}
          onChange={(event) => setSpecies(event.target.value as PetReminderSpecies)}
        >
          {petReminderSpecies.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
        <div className="rounded-xl border border-border p-3 text-sm">
          <p className="font-semibold">Leerán:</p>
          <p>
            {title}. {body}
          </p>
        </div>
        <button type="submit" className={`${buttonClass("primary")} w-full sm:w-auto`}>
          Enviar recordatorio
        </button>
      </div>
    </ActionForm>
  );
}
