"use client";

import { useState } from "react";
import { SelectField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { keepValues } from "@/components/ui/keep-values";
import { BelongingsField, type Household } from "./BelongingsField";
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
  household: Household;
  /** Recibe `personId`, `fromUnitId`, `toUnitId`, `relation` y lo de `BelongingsField`. */
  action: ResidentAction;
};

/**
 * Mudanza dentro del condominio (ej: de la Casa 77 a la 14): la persona conserva su cuenta, su correo
 * y su historial, y se lleva todo lo vigente. Solo se elige qué se lleva si alguien más se queda en la casa.
 */
export function MovePersonForm({
  personId,
  personName,
  fromUnitId,
  unitOptions,
  relationOptions,
  currentRelation,
  household,
  action,
}: Props) {
  // * La persona sale de esta vivienda con el éxito: se notifica al responder (ver useResultAction).
  const [state, formAction, pending] = useResultAction<ResidentFormState>(action, { status: "idle" });
  // * Controlados, con `keepValues`: si la mudanza falla, la relación no vuelve sola a la anterior.
  const [toUnitId, setToUnitId] = useState("");
  const [relation, setRelation] = useState(currentRelation);
  const takesAll =
    household.leaving.preset === "all" &&
    !household.leaving.choose &&
    household.vehicles.length + household.pets.length > 0;
  const id = `move-${personId}-${fromUnitId}`;

  return (
    <form action={formAction} onReset={keepValues} className="space-y-4">
      <input type="hidden" name="personId" value={personId} />
      <input type="hidden" name="fromUnitId" value={fromUnitId} />
      <div className="space-y-2">
        <p>{personName} conserva su cuenta y su historial; deja esta vivienda y pasa a la nueva.</p>
        <p className="text-sm text-muted">
          {`Se lleva ${takesAll ? "los vehículos y las mascotas de la casa, y " : ""}sus visitas frecuentes, reservas futuras, visitas autorizadas y encomiendas por retirar.`}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id={`${id}-to`}
          name="toUnitId"
          label="Nueva vivienda"
          value={toUnitId}
          onChange={(event) => setToUnitId(event.target.value)}
          required
        >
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
          value={relation}
          onChange={(event) => setRelation(event.target.value)}
        >
          {relationOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
      </div>
      <BelongingsField household={household} personName={personName} fallback="all" />
      <FormMessage state={state} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        {pending ? "Guardando…" : "Cambiar de vivienda"}
      </button>
    </form>
  );
}
