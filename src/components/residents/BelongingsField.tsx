"use client";

import { Fragment, useId, useState } from "react";
import { householdText, type HouseholdLeaving } from "@/lib/residents";
import { FieldError } from "@/components/ui/FormField";
import { useRequiredField } from "@/components/ui/useRequiredField";
import type { Option } from "./types";

/** Vehículos y mascotas de la casa (`value`: id) y qué pasa con ellos si la persona se va. */
export type Household = { vehicles: Option[]; pets: Option[]; leaving: HouseholdLeaving };

type Props = { household: Household; personName: string; /** Lo marcado de partida si no se sabe. */ fallback?: "all" };

/**
 * Qué se lleva quien se va, cuando alguien más se queda en la casa (ej: una separación): todo, algunos o nada. Envía
 * `household` y, con "algunos", un `vehicleId` o `petId` por casilla. Si no hay nada que elegir, no muestra nada.
 */
export function BelongingsField({ household: { vehicles, pets, leaving }, personName, fallback }: Props) {
  const [picked, setPicked] = useState<string | undefined>(leaving.preset ?? fallback);
  // * Lo marcado se conserva al cambiar de opción y, con `keepValues` en el formulario, si la acción falla.
  const [chosen, setChosen] = useState<string[]>([]);
  const missing = useRequiredField();
  const groupId = useId();
  const things = householdText(vehicles.length, pets.length);
  if (!things || !leaving.choose) return null;
  const options = [
    { value: "all", label: `Todo: ${things}` },
    ...(vehicles.length + pets.length > 1 ? [{ value: "some", label: "Solo algunos" }] : []),
    { value: "none", label: "Nada: se queda en la casa" },
  ];
  const items = [
    ...vehicles.map((option) => ({ ...option, name: "vehicleId" })),
    ...pets.map((option) => ({ ...option, name: "petId" })),
  ];
  return (
    <fieldset>
      <legend className="text-sm font-semibold">De lo registrado en la casa, ¿qué se lleva {personName}?</legend>
      {options.map((option) => (
        <Fragment key={option.value}>
          <label className="flex min-h-11 cursor-pointer items-center gap-2">
            <input
              type="radio"
              name="household"
              value={option.value}
              checked={picked === option.value}
              onChange={() => setPicked(option.value)}
              required
              className="h-5 w-5 shrink-0 accent-primary"
            />
            <span>{option.label}</span>
          </label>
          {option.value === "some" && picked === "some" && (
            <div role="group" aria-labelledby={groupId} className="pl-7">
              <p id={groupId} className="text-sm font-semibold">
                ¿Cuáles se lleva?
              </p>
              {items.map((item, index) => (
                <label key={item.value} className="flex min-h-11 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    name={item.name}
                    value={item.value}
                    checked={chosen.includes(item.value)}
                    onChange={(event) => {
                      missing.clear();
                      setChosen(
                        event.target.checked ? [...chosen, item.value] : chosen.filter((value) => value !== item.value),
                      );
                    }}
                    // * Sin ninguno marcado, la primera casilla impide enviar.
                    ref={
                      index === 0
                        ? (input) => {
                            input?.setCustomValidity(chosen.length ? "" : "Marca al menos uno.");
                          }
                        : undefined
                    }
                    onInvalid={missing.onInvalid}
                    aria-invalid={index === 0 && missing.error ? true : undefined}
                    aria-describedby={index === 0 && missing.error ? `${groupId}-error` : undefined}
                    className="h-5 w-5 shrink-0 accent-primary"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
              {missing.error && <FieldError id={`${groupId}-error`}>{missing.error}</FieldError>}
            </div>
          )}
        </Fragment>
      ))}
    </fieldset>
  );
}
