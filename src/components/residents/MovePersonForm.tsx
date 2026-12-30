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
  /**
   * Visitas frecuentes que pidió para la vivienda actual: se elige cuáles se lleva (marcadas de partida,
   * sin un nuevo visto bueno); las demás se dan de baja.
   */
  frequentVisitors?: Option[];
  /** Mascotas de la vivienda actual: se elige cuáles se lleva (marcadas de partida); las demás se quedan. */
  pets?: Option[];
  /**
   * Recibe `personId`, `fromUnitId`, `toUnitId`, `relation`, un `vehicleId` por patente, un `frequentVisitorId` por
   * visita y un `petId` por mascota.
   */
  action: ResidentAction;
};

/**
 * Mudanza dentro del condominio (ej: de la Casa 77 a la 14): la persona conserva su cuenta, su correo
 * y su historial. Las patentes y las mascotas son de la vivienda, por eso se elige cuáles se lleva.
 */
export function MovePersonForm({
  personId,
  personName,
  fromUnitId,
  unitOptions,
  relationOptions,
  currentRelation,
  plates,
  frequentVisitors = [],
  pets = [],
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
      {frequentVisitors.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold">Visitas frecuentes que se lleva</legend>
          <p className="text-sm text-muted">
            Pasan a la nueva vivienda sin volver a aprobarlas, si caben en su límite. Las que desmarques se dan de baja.
          </p>
          {frequentVisitors.map((visitor) => (
            <label key={visitor.value} className="flex min-h-11 w-fit cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                name="frequentVisitorId"
                value={visitor.value}
                defaultChecked
                className="h-5 w-5 accent-primary"
              />
              <span>{visitor.label}</span>
            </label>
          ))}
        </fieldset>
      )}
      {pets.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold">Mascotas que se lleva</legend>
          <p className="text-sm text-muted">
            Pasan a la nueva vivienda con sus fotos y sus avisos. Desmarca las que se quedan.
          </p>
          {pets.map((pet) => (
            <label key={pet.value} className="flex min-h-11 w-fit cursor-pointer items-center gap-2">
              <input type="checkbox" name="petId" value={pet.value} defaultChecked className="h-5 w-5 accent-primary" />
              <span>{pet.label}</span>
            </label>
          ))}
        </fieldset>
      )}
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
