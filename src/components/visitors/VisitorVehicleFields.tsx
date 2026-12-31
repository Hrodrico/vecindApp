import { SelectField } from "@/components/ui/FormField";
import { PlateField } from "@/components/ui/PlateField";
import { optionCard } from "./option-card";
import type { VisitorEntry } from "./useVisitorEntry";
import type { Option, SpotOption } from "./visitor-entry-types";

function spotLabel(spot: SpotOption, unitId: string) {
  return `${spotState(spot, unitId)}${spot.accessible ? " · personas con discapacidad" : ""}`;
}

function spotState(spot: SpotOption, unitId: string) {
  if (unitId && spot.reservedFor.includes(unitId)) return `${spot.label} · reservado por esta vivienda`;
  if (spot.overstayed) return `${spot.label} · ocupado (plazo vencido)`;
  if (spot.busyUntil) return `${spot.label} · ocupado hasta ${spot.busyUntil}`;
  return `${spot.label} · libre`;
}

/** Dónde deja el vehículo, su patente y el estacionamiento de visitas que ocupa. */
export function VisitorVehicleFields({
  entry,
  parkingOptions,
  spots,
}: {
  entry: VisitorEntry;
  parkingOptions: Option[];
  spots: SpotOption[];
}) {
  const { values, errors, change, validate, leavePlate, toggleForeign } = entry;
  return (
    <>
      <fieldset>
        <legend className="mb-1 block text-sm font-semibold">Dónde deja el vehículo</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {parkingOptions.map((option) => (
            <label key={option.value} className={optionCard}>
              <input
                type="radio"
                name="parking"
                value={option.value}
                checked={values.parking === option.value}
                onChange={() => change("parking", option.value)}
                className="h-5 w-5 shrink-0 accent-primary"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      {values.parking !== "none" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <PlateField
              id="visitor-plate"
              name="plate"
              label="Patente"
              placeholder={values.foreignPlate ? "AB123CD" : "AAAA-00"}
              hint={
                values.foreignPlate
                  ? "Patente extranjera: 4 a 8 letras y números."
                  : "Autos: AAAA-00 o AA-0000. Motos: AAA-00 o AA-000."
              }
              value={values.plate}
              error={errors.plate}
              foreign={values.foreignPlate === "on"}
              onValueChange={(value) => change("plate", value)}
              onBlur={leavePlate}
            />
            <label className="mt-2 flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="foreignPlate"
                checked={values.foreignPlate === "on"}
                onChange={(e) => toggleForeign("foreignPlate", e.target.checked)}
                className="h-5 w-5 accent-primary"
              />
              Patente extranjera
            </label>
          </div>
          {values.parking === "visitor_spot" && (
            <SelectField
              id="visitor-spot"
              name="spotId"
              label="Estacionamiento que ocupa"
              hint="Sin reserva de la vivienda, queda ocupado hasta su salida (como máximo, lo que dura una reserva)."
              value={values.spotId}
              error={errors.spotId}
              onChange={(e) => change("spotId", e.target.value)}
              onBlur={() => validate("spotId")}
            >
              <option value="" disabled>
                Elige el estacionamiento
              </option>
              {spots.map((spot) => {
                const blocked =
                  (Boolean(spot.busyUntil) || Boolean(spot.overstayed)) &&
                  !(values.unitId && spot.reservedFor.includes(values.unitId));
                return (
                  <option key={spot.value} value={spot.value} disabled={blocked}>
                    {spotLabel(spot, values.unitId)}
                  </option>
                );
              })}
            </SelectField>
          )}
        </div>
      )}
    </>
  );
}
