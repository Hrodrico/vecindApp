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
  /** Lo de la casa (vehículos y mascotas) se va con esta persona. */
  takesHousehold: boolean;
  /** Recibe `personId`, `fromUnitId`, `toUnitId` y `relation`. */
  action: ResidentAction;
};

/**
 * Mudanza dentro del condominio (ej: de la Casa 77 a la 14): la persona conserva su cuenta, su correo
 * y su historial, y todo lo vigente va incluido. No se elige qué: lo que ya no corresponda se da de baja después.
 */
export function MovePersonForm({
  personId,
  personName,
  fromUnitId,
  unitOptions,
  relationOptions,
  currentRelation,
  takesHousehold,
  action,
}: Props) {
  // * La persona sale de esta vivienda con el éxito: se notifica al responder (ver useResultAction).
  const [state, formAction, pending] = useResultAction<ResidentFormState>(action, { status: "idle" });
  const id = `move-${personId}-${fromUnitId}`;

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="personId" value={personId} />
      <input type="hidden" name="fromUnitId" value={fromUnitId} />
      <div className="space-y-2">
        <p>{personName} conserva su cuenta y su historial; deja esta vivienda y pasa a la nueva.</p>
        <p className="text-sm text-muted">
          {takesHousehold
            ? "Se lleva los vehículos y las mascotas de la casa, y sus visitas frecuentes, reservas futuras, visitas autorizadas y encomiendas por retirar."
            : "Se lleva sus visitas frecuentes, reservas futuras, visitas autorizadas y encomiendas por retirar. Los vehículos y las mascotas se quedan en esta vivienda."}
        </p>
      </div>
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
