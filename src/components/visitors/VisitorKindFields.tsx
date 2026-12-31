import { Alert } from "@/components/ui/Alert";
import { KindOption } from "./KindOption";
import type { VisitorEntry } from "./useVisitorEntry";
import type { VisitorEntryFormProps } from "./visitor-entry-types";

/** Qué tipo de visita es y, si hay apuro, registrarla sin identificar. */
export function VisitorKindFields({ entry, kinds }: { entry: VisitorEntry; kinds: VisitorEntryFormProps["kinds"] }) {
  const { values, change, allowsUnidentified, unidentified } = entry;
  return (
    <>
      <fieldset>
        <legend className="mb-1 block text-sm font-semibold">Tipo</legend>
        {/* * En 2 × 2 también en el celular: uno bajo otro ocupaban media pantalla. */}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2 sm:grid-cols-2">
          {kinds.map((kind) => (
            <KindOption
              key={kind.value}
              idPrefix="visitor-kind"
              option={kind}
              checked={values.kind === kind.value}
              onSelect={() => change("kind", kind.value)}
            />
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
