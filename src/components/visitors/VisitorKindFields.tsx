import { Alert } from "@/components/ui/Alert";
import { optionCard } from "./option-card";
import type { VisitorEntry } from "./useVisitorEntry";
import type { VisitorEntryFormProps } from "./visitor-entry-types";

/** Los tipos en 2 × 2: con la descripción en varias líneas, el círculo va arriba, junto al nombre. */
const kindCard = optionCard.replace("items-center", "items-start");

/** Qué tipo de visita es y, si hay apuro, registrarla sin identificar. */
export function VisitorKindFields({ entry, kinds }: { entry: VisitorEntry; kinds: VisitorEntryFormProps["kinds"] }) {
  const { values, change, allowsUnidentified, unidentified } = entry;
  return (
    <>
      <fieldset>
        <legend className="mb-1 block text-sm font-semibold">Tipo</legend>
        {/* * En 2 × 2 también en el celular: uno bajo otro ocupaban media pantalla. */}
        <div className="grid grid-cols-2 gap-2">
          {kinds.map((kind) => (
            <label key={kind.value} className={kindCard}>
              <input
                type="radio"
                name="kind"
                value={kind.value}
                checked={values.kind === kind.value}
                onChange={() => change("kind", kind.value)}
                aria-label={kind.label}
                aria-describedby={`visitor-kind-${kind.value}`}
                className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
              />
              <span aria-hidden>
                <span className="block font-semibold">{kind.label}</span>
                <span id={`visitor-kind-${kind.value}`} className="block text-sm text-muted">
                  {kind.hint}
                </span>
              </span>
            </label>
          ))}
        </div>
        {allowsUnidentified && (
          <label className="mt-2 flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="unidentified"
              checked={values.unidentified === "on"}
              onChange={(e) => change("unidentified", e.target.checked ? "on" : "")}
              aria-describedby={unidentified ? "visitor-unidentified-warning" : undefined}
              className="h-5 w-5 accent-primary"
            />
            Registrar sin identificar (hay apuro)
          </label>
        )}
      </fieldset>

      {unidentified && (
        <Alert severity="warning" id="visitor-unidentified-warning">
          Este ingreso quedará sin nombre ni documento. Si después hay un problema, no se podrá saber quién entró. Úsalo
          solo si hay apuro.
        </Alert>
      )}
    </>
  );
}
