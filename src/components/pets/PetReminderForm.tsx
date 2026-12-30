"use client";

import { useState } from "react";
import { petReminderSpecies, petReminderText, type PetReminderSpecies } from "@/lib/pet-reports";
import type { ResultAction } from "@/components/ui/action-result";
import { ActionForm } from "@/components/ui/ActionForm";
import { ConfirmSubmit } from "@/components/ui/ConfirmSubmit";
import { SelectField } from "@/components/ui/FormField";

/** Recordatorio general por fecas, cuando no se sabe de quién son: va a todas las casas con esa mascota. */
export function PetReminderForm({ action }: { /** Recibe `species`. */ action: ResultAction }) {
  const [species, setSpecies] = useState<PetReminderSpecies | "">("");
  const message = species && petReminderText(species);
  const homes = petReminderSpecies.find((option) => option.value === species)?.label.toLowerCase();
  return (
    <ActionForm
      action={async (previous, formData) => {
        const result = await action(previous, formData);
        if (result.status === "success") setSpecies("");
        return result;
      }}
      className="space-y-4"
    >
      <div className="space-y-4">
        <p className="text-sm text-muted">
          Para cuando aparecen fecas y no se sabe de quién son. No nombra a nadie y se envía como máximo una vez por
          semana.
        </p>
        <SelectField
          id="reminder-species"
          name="species"
          label="¿A quiénes?"
          required
          value={species}
          onChange={(event) => setSpecies(event.target.value as PetReminderSpecies | "")}
        >
          <option value="">Elige una opción</option>
          {petReminderSpecies.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
        {message && (
          <div className="rounded-xl border border-border p-3 text-sm">
            <p className="font-semibold">Leerán:</p>
            <p>
              {message.title}. {message.body}
            </p>
          </div>
        )}
        <ConfirmSubmit
          label="Enviar recordatorio"
          question={`¿Enviarlo a todas las ${homes}? No se puede deshacer.`}
          confirmLabel="Sí, enviar"
          className="w-full sm:w-auto"
        />
      </div>
    </ActionForm>
  );
}
