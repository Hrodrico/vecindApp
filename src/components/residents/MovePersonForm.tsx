"use client";

import { SelectField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import type { Option, ResidentAction, ResidentFormState } from "./types";
import { useResultAction } from "@/components/ui/useNotifyResult";

type Props = {
  personId: string;
  personName: string;
  fromUnitId: string;
  /** Viviendas a las que se puede mudar (sin la actual ni otras donde ya esté). */
  unitOptions: Option[];
  relationOptions: Option[];
  currentRelation: string;
  /** Patentes de la vivienda actual: se elige cuáles se lleva. */
  plates: Option[];
  /** Recibe `personId`, `fromUnitId`, `toUnitId`, `relation` y un `vehicleId` por patente. */
  action: ResidentAction;
};

/**
 * Mudanza dentro del condominio (ej: de la Casa 77 a la 14): la persona conserva su cuenta, su correo
 * y su historial. Las patentes son de la vivienda, por eso se elige cuáles se lleva.
 */
export function MovePersonForm({
  personId,
  personName,
  fromUnitId,
  unitOptions,
  relationOptions,
  currentRelation,
  plates,
  action,
}: Props) {
  // * La persona sale de esta vivienda con el éxito: se notifica al responder (ver useResultAction).
  const [state, formAction, pending] = useResultAction<ResidentFormState>(action, { status: "idle" });
  const id = `move-${personId}-${fromUnitId}`;

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="personId" value={personId} />
      <input type="hidden" name="fromUnitId" value={fromUnitId} />
      <p>{personName} conserva su cuenta y su historial; deja esta vivienda y pasa a la nueva.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField id={`${id}-to`} name="toUnitId" label="Nueva vivienda" defaultValue="" required>
          <option value="" disabled>
            Elige la vivienda
          </option>
          {unitOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
        <SelectField
          id={`${id}-relation`}
          name="relation"
          label="Relación con la nueva vivienda"
          defaultValue={currentRelation}
        >
          {relationOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
      </div>
      {plates.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold">Patentes que se lleva</legend>
          {plates.map((plate) => (
            <label key={plate.value} className="flex min-h-11 w-fit cursor-pointer items-center gap-2">
              <input type="checkbox" name="vehicleId" value={plate.value} className="h-5 w-5 accent-primary" />
              <span className="font-mono font-semibold">{plate.label}</span>
            </label>
          ))}
        </fieldset>
      )}
      <FormMessage state={state} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
      >
        {pending ? "Guardando…" : "Cambiar de vivienda"}
      </button>
    </form>
  );
}
