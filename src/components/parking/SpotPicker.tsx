import { useId } from "react";
import { FieldError } from "@/components/ui/FormField";
import { AccessibleIcon } from "@/components/ui/icons";
import type { ParkingSpot } from "@/types/site";

type Props = {
  /** Junto al título, ej: "(5 libres en ese horario)". */
  detail: string;
  spots: ParkingSpot[];
  freeIds: ReadonlySet<string>;
  selected: readonly string[];
  /** Al tocar uno libre: lo elige o, con `max`, también lo quita. */
  onToggle: (spotId: string) => void;
  /** Cuántos se pueden elegir a la vez. Sin él se elige solo uno. */
  max?: number;
  /** Bajo el título, ej: "Puedes elegir hasta 3.". */
  hint?: string;
  error?: string;
};

/**
 * Elegir uno o varios estacionamientos libres (campo `spotId`); los ocupados se ven tachados. Al llegar a `max`, los
 * demás se bloquean sin tachar: están libres, pero no se pueden sumar. Los de personas con discapacidad van en azul
 * mientras se pueden elegir, igual que en la ocupación (`SpotGrid`).
 */
export function SpotPicker({ detail, spots, freeIds, selected, onToggle, max, hint, error }: Props) {
  const id = useId();
  const full = max !== undefined && selected.length >= max;
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <fieldset aria-describedby={describedBy || undefined}>
      <legend className="mb-2 text-sm font-semibold">
        Estacionamiento <span className="font-normal text-muted">{detail}</span>
      </legend>
      {hint && (
        <p id={`${id}-hint`} role="status" className="-mt-1 mb-2 text-sm text-muted">
          {hint}
        </p>
      )}
      <div className="grid grid-cols-5 gap-2 sm:grid-cols-7 lg:grid-cols-13">
        {spots.map((spot) => {
          const available = freeIds.has(spot.id);
          const checked = available && selected.includes(spot.id);
          const blocked = available && full && !checked;
          return (
            <label
              key={spot.id}
              className={`relative flex min-h-12 items-center justify-center rounded-xl border text-base font-bold transition has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-2 has-focus-visible:outline-primary ${
                !available
                  ? "cursor-not-allowed border-dashed border-border bg-surface text-muted line-through"
                  : blocked
                    ? "cursor-not-allowed border-border bg-surface text-muted"
                    : `cursor-pointer active:scale-95 ${
                        spot.accessible
                          ? "border-accessible bg-[color-mix(in_oklab,var(--color-accessible)_12%,var(--color-background))] text-accessible"
                          : "border-control bg-background"
                      }`
              }`}
            >
              <input
                type={max === undefined ? "radio" : "checkbox"}
                name="spotId"
                value={spot.id}
                checked={checked}
                disabled={!available || blocked}
                onChange={() => onToggle(spot.id)}
                aria-label={`${spot.label}${spot.accessible ? " (para personas con discapacidad)" : ""}${available ? "" : ", ocupado"}`}
                className="sr-only"
              />
              {spot.id}
              {spot.accessible && <AccessibleIcon className="absolute top-1 right-1 h-3.5 w-3.5" />}
            </label>
          );
        })}
      </div>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </fieldset>
  );
}
