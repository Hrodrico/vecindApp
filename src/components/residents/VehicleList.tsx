"use client";

import { useActionState, useState } from "react";
import { PlateField } from "@/components/ui/PlateField";
import { FormMessage } from "@/components/ui/FormMessage";
import type { Option, ResidentAction } from "./types";

type Props = {
  unitId: string;
  unitLabel: string;
  /** `value`: id de la patente; `label`: la patente con guion. */
  plates: Option[];
  /** Recibe `unitId`, `plate` y `foreign` ("on" si es extranjera). */
  addAction: ResidentAction;
  /** Recibe `unitId` y `vehicleId`. */
  deleteAction: ResidentAction;
};

/** Patentes de la vivienda: se agregan con su formato validado y se quitan de una en una. */
export function VehicleList({ unitId, unitLabel, plates, addAction, deleteAction }: Props) {
  const [addState, add, adding] = useActionState(addAction, { status: "idle" });
  const [deleteState, remove, removing] = useActionState(deleteAction, { status: "idle" });
  // * Controlado: si la patente no es válida se conserva lo escrito para corregirlo; se limpia al agregarla.
  const [plate, setPlate] = useState("");
  const [foreign, setForeign] = useState(false);
  const [seen, setSeen] = useState(addState);
  if (addState !== seen) {
    setSeen(addState);
    if (addState.status === "success") {
      setPlate("");
      setForeign(false);
    }
  }

  return (
    <div className="space-y-4">
      {plates.length ? (
        <ul aria-label={`Patentes de ${unitLabel}`} className="flex flex-wrap gap-2">
          {plates.map((vehicle) => (
            <li
              key={vehicle.value}
              className="flex items-center gap-1 rounded-xl border border-border bg-background py-1 pr-1 pl-3"
            >
              <span className="font-mono font-semibold">{vehicle.label}</span>
              <form action={remove}>
                <input type="hidden" name="unitId" value={unitId} />
                <input type="hidden" name="vehicleId" value={vehicle.value} />
                <button
                  type="submit"
                  disabled={removing}
                  aria-label={`Quitar la patente ${vehicle.label}`}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-lg font-bold text-muted transition hover:bg-surface hover:text-foreground"
                >
                  ×
                </button>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Sin patentes registradas.</p>
      )}
      <FormMessage state={deleteState} />

      <form action={add} className="space-y-3">
        <input type="hidden" name="unitId" value={unitId} />
        <PlateField
          id={`plate-${unitId}`}
          name="plate"
          label="Agregar patente"
          placeholder={foreign ? "AB123CD" : "BBCC-12"}
          error={addState.status === "error" ? addState.message : undefined}
          value={plate}
          foreign={foreign}
          onValueChange={setPlate}
          required
        />
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="foreign"
            checked={foreign}
            onChange={(event) => setForeign(event.target.checked)}
            className="h-5 w-5 accent-primary"
          />
          Es extranjera (sin formato chileno)
        </label>
        {addState.status === "success" && <FormMessage state={addState} />}
        <button
          type="submit"
          disabled={adding}
          className="min-h-11 w-full rounded-full border border-border px-6 font-semibold transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:border-accent not-disabled:hover:bg-accent/15 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
        >
          {adding ? "Agregando…" : "Agregar patente"}
        </button>
      </form>
    </div>
  );
}
