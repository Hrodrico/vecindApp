import { Alert } from "@/components/ui/Alert";
import { FormMessage } from "@/components/ui/FormMessage";
import type { VisitorEntry } from "./useVisitorEntry";

/** Lo que conserjería sabe antes de registrar: límite de reservas, visita frecuente o conocida, y el resultado. */
export function VisitorEntryNotices({ entry, maxPerUnit }: { entry: VisitorEntry; maxPerUnit: number }) {
  const { state, values, unitLabel, labelOf, load, overLimit, frequentHere, frequentMatches, pass, mismatch, known } =
    entry;
  return (
    <div aria-live="polite" className="min-h-6 space-y-1">
      {overLimit && (
        <Alert severity="warning">
          {unitLabel} ya tiene {load} reservas de estacionamiento vigentes (máximo {maxPerUnit}). La visita entra igual
          y sería la {load + 1}.ª: avisa a la vivienda.
        </Alert>
      )}
      {frequentHere ? (
        <Alert severity="info" data-frequent="here">
          Visita frecuente de {labelOf(frequentHere.unitId)} ({frequentHere.label}): entra sin anunciarse.
        </Alert>
      ) : (
        frequentMatches.length > 0 &&
        // * Autorizada para esta casa: lo que hay que hacer ya lo dice su aviso.
        !(pass && !mismatch) && (
          <Alert severity="warning" data-frequent="other">
            Es visita frecuente de {[...new Set(frequentMatches.map((visitor) => labelOf(visitor.unitId)))].join(", ")}
            {values.unitId ? ", no de esta vivienda: anúnciala." : "."}
          </Alert>
        )
      )}
      {known && <p className="text-sm font-semibold text-accent-text">{known}</p>}
      <FormMessage state={state} />
    </div>
  );
}
