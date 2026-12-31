"use client";

import { useState } from "react";
import { MAX_PET_REMOVAL_TEXT, petRemovalReasons } from "@/lib/pet-removals";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/button-styles";
import { SelectField, TextareaField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { keepValues } from "@/components/ui/keep-values";
import { useResultAction } from "@/components/ui/useNotifyResult";

type Props = {
  petId: string;
  name: string;
  /** Recibe `petId`, `reason` y `note`. */
  action: ResultAction;
};

/** Pedirle a la administración la baja de una mascota que necesita su autorización. */
export function PetRemovalForm({ petId, name, action }: Props) {
  const [state, formAction, pending] = useResultAction(action, idle);
  const [reason, setReason] = useState("");
  return (
    <form action={formAction} onReset={keepValues} className="space-y-3">
      <input type="hidden" name="petId" value={petId} />
      <Alert severity="info">
        La baja de {name} la autoriza la administración. Mientras responde, sigue en el censo.
      </Alert>
      <SelectField
        id={`removal-reason-${petId}`}
        name="reason"
        label="¿Por qué?"
        required
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      >
        <option value="">Elige una opción</option>
        {Object.entries(petRemovalReasons).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <TextareaField
        id={`removal-note-${petId}`}
        name="note"
        rows={2}
        maxLength={MAX_PET_REMOVAL_TEXT}
        required={reason === "other"}
        label={
          reason === "other" ? (
            "Cuéntanos el motivo"
          ) : (
            <>
              Detalle <span className="font-normal text-muted">(opcional)</span>
            </>
          )
        }
      />
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary")} w-full sm:w-auto`}>
        Pedir la baja
      </button>
    </form>
  );
}
