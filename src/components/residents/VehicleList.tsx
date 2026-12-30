"use client";

import { useActionState, useState } from "react";
import { PlateField } from "@/components/ui/PlateField";
import { FormMessage } from "@/components/ui/FormMessage";
import { idle } from "@/components/ui/action-result";
import { useResultAction } from "@/components/ui/useNotifyResult";
import { ClosingDetails } from "@/components/ui/CloseOnSuccess";
import { ChevronDownIcon, PlusIcon } from "@/components/ui/icons";
import type { Option, ResidentAction } from "./types";
import { buttonClass } from "@/components/ui/button-styles";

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

/**
 * Patentes de la vivienda: siempre a la vista, cada una con su botón para quitarla. Agregar es ocasional: va plegado en
 * "+ Patente nueva" (abierto si aún no hay ninguna) y se cierra solo al agregarla.
 */
export function VehicleList({ unitId, unitLabel, plates, addAction, deleteAction }: Props) {
  const [addState, add, adding] = useActionState(addAction, { status: "idle" });
  // * La patente quitada desaparece con su botón: así el foco no se pierde.
  const [deleteState, remove, removing] = useResultAction(deleteAction, idle);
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
                  className="flex h-11 w-11 items-center justify-center rounded-full text-lg font-bold text-muted transition hover:bg-surface hover:text-foreground"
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

      <ClosingDetails
        open={plates.length === 0}
        className="group/plate rounded-2xl border-2 border-dashed border-border transition-colors open:border-solid not-open:hover:border-accent not-open:hover:bg-accent/15"
      >
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-2 font-semibold [&::-webkit-details-marker]:hidden">
          <PlusIcon aria-hidden className="h-5 w-5 shrink-0 text-primary" />
          Patente nueva
          <ChevronDownIcon
            aria-hidden
            className="ml-auto h-5 w-5 shrink-0 text-muted transition-transform duration-200 group-open/plate:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <form action={add} className="space-y-3 px-4 pb-4">
          <input type="hidden" name="unitId" value={unitId} />
          <PlateField
            id={`plate-${unitId}`}
            name="plate"
            label="Patente"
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
          {/* * El error va en el campo. Siempre montado: si aparece recién con el éxito, no cierra el panel. */}
          <FormMessage state={addState.status === "error" ? idle : addState} />
          <button type="submit" disabled={adding} className={`${buttonClass("secondary", "md")} w-full sm:w-auto`}>
            {adding ? "Agregando…" : "Agregar patente"}
          </button>
        </form>
      </ClosingDetails>
    </div>
  );
}
