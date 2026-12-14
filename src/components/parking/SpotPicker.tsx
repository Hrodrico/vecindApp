import { FieldError } from "@/components/ui/FormField";
import { AccessibleIcon } from "@/components/ui/icons";
import type { ParkingSpot } from "@/types/site";

type Props = {
  /** Junto al título, ej: "(5 libres en ese horario)". */
  detail: string;
  spots: ParkingSpot[];
  freeIds: ReadonlySet<string>;
  value?: string;
  onChange: (spotId: string) => void;
  error?: string;
};

/** Elegir un estacionamiento libre (campo `spotId`); los ocupados se ven tachados. */
export function SpotPicker({ detail, spots, freeIds, value, onChange, error }: Props) {
  return (
    <fieldset aria-describedby={error ? "spot-error" : undefined}>
      <legend className="mb-2 text-sm font-semibold">
        Estacionamiento <span className="font-normal text-muted">{detail}</span>
      </legend>
      <div className="grid grid-cols-5 gap-2 sm:grid-cols-7 lg:grid-cols-13">
        {spots.map((spot) => {
          const available = freeIds.has(spot.id);
          return (
            <label
              key={spot.id}
              className={`relative flex h-12 items-center justify-center rounded-xl border text-base font-bold transition has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-2 has-focus-visible:outline-primary ${
                available
                  ? "cursor-pointer border-border bg-background active:scale-95"
                  : "cursor-not-allowed border-dashed border-border bg-surface text-muted line-through"
              }`}
            >
              <input
                type="radio"
                name="spotId"
                value={spot.id}
                checked={available && spot.id === value}
                disabled={!available}
                onChange={() => onChange(spot.id)}
                aria-label={`${spot.label}${spot.accessible ? " (para personas con discapacidad)" : ""}${available ? "" : ", ocupado"}`}
                className="sr-only"
              />
              {spot.id}
              {spot.accessible && <AccessibleIcon className="absolute top-1 right-1 h-3.5 w-3.5" />}
            </label>
          );
        })}
      </div>
      {error && <FieldError id="spot-error">{error}</FieldError>}
    </fieldset>
  );
}
