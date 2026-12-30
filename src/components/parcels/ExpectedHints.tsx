import type { ParcelFormFields } from "@/lib/parcels";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/button-styles";
import { moveFocusIfLost } from "@/components/ui/keep-focus";
import type { ExpectedHint } from "./types";

type Props = {
  /** Lo que anunciaron los vecinos de la casa elegida. */
  hints: ExpectedHint[];
  values: ParcelFormFields;
  /** "Es esta": completa el formulario con lo anunciado. */
  onUse: (fields: Partial<ParcelFormFields>) => void;
};

/** Lo que la casa espera o pidió no recibir, para completar el formulario con un toque. */
export function ExpectedHints({ hints, values, onUse }: Props) {
  const letter = values.letter === "on";
  return (
    <>
      {hints.map((hint) => {
        if (hint.instruction === "reject")
          return (
            <Alert key={hint.id} severity="warning" role="status">
              <p className="font-semibold">{hint.label}</p>
              {hint.note && <p className="mt-0.5">{hint.note}</p>}
              <p className="mt-0.5">Si es esa, no la recibas y márcalo arriba, en Indicaciones de los vecinos.</p>
            </Alert>
          );
        const used =
          hint.personId === values.recipient &&
          hint.letter === letter &&
          (letter || (hint.courier === values.courier && (hint.courierOther ?? "") === values.courierOther));
        return (
          <Alert key={hint.id} severity="info" role="status">
            <p className="font-semibold">{hint.label}</p>
            {hint.note && <p className="mt-0.5">{hint.note}</p>}
            {used ? (
              <p className="mt-0.5">Coincide con esta encomienda.</p>
            ) : (
              <button
                type="button"
                onClick={() => {
                  // * El botón desaparece: el foco va a la empresa, que es lo que sigue.
                  moveFocusIfLost(() => document.getElementById("parcel-courier"));
                  onUse({
                    recipient: hint.personId,
                    courier: hint.courier,
                    courierOther: hint.courierOther ?? "",
                    letter: hint.letter ? "on" : "",
                  });
                }}
                className={`${buttonClass("secondary", "sm")} mt-2`}
              >
                Es esta
              </button>
            )}
          </Alert>
        );
      })}
    </>
  );
}
