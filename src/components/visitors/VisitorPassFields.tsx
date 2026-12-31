import { boothText, type BoothTerm } from "@/lib/booth-terms";
import {
  MAX_PASS_PLATES,
  type VisitorPassErrors,
  type VisitorPassField,
  type VisitorPassFields,
} from "@/lib/visitor-passes";
import { Alert } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/button-styles";
import { PlusIcon } from "@/components/ui/icons";
import { moveFocusIfLost } from "@/components/ui/keep-focus";
import { PlateField } from "@/components/ui/PlateField";
import { RutField } from "@/components/ui/RutField";

type FieldsProps = {
  values: VisitorPassFields;
  errors: VisitorPassErrors;
  change: (field: VisitorPassField, value: string) => void;
  validate: (field: VisitorPassField) => void;
  isCompany: boolean;
};

const checkRow = "mt-2 flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm";
const checkbox = "h-5 w-5 shrink-0 accent-primary";
/** Una visita trae una sola; una empresa, hasta MAX_PASS_PLATES. */
export const plateFields = ["plate", "plate2", "plate3"] as const;

/** El RUT de quien viene (o del encargado) o, si es extranjero, su documento. */
export function PassDocumentField({
  values,
  errors,
  change,
  validate,
  isCompany,
  term,
  onForeignChange,
}: FieldsProps & { term: BoothTerm; onForeignChange: (foreign: boolean) => void }) {
  const foreign = values.foreignDocument === "on";
  return (
    <div>
      <RutField
        id="pass-rut"
        name="rut"
        autoComplete="off"
        label={`${foreign ? "Pasaporte o documento" : "RUT"}${isCompany ? " del encargado" : ""}`}
        hint={boothText("La conserjería se lo pregunta al llegar.", term)}
        placeholder={foreign ? "AAB123456" : "12.345.678-5"}
        value={values.rut}
        error={errors.rut}
        foreign={foreign}
        onValueChange={(value) => change("rut", value)}
        onBlur={() => validate("rut")}
      />
      <label className={checkRow}>
        <input
          type="checkbox"
          name="foreignDocument"
          checked={foreign}
          onChange={(event) => onForeignChange(event.target.checked)}
          className={checkbox}
        />
        Es extranjero (sin RUT chileno)
      </label>
    </div>
  );
}

type PlatesProps = FieldsProps & {
  /** Las patentes a la vista: una visita, una; una empresa, las que agregue. */
  plates: readonly (typeof plateFields)[number][];
  onAddPlate: () => void;
  onForeignChange: (foreign: boolean) => void;
};

/** La patente de la visita o las de la empresa. */
export function PassPlateFields({
  values,
  errors,
  change,
  validate,
  isCompany,
  plates,
  onAddPlate,
  onForeignChange,
}: PlatesProps) {
  const foreignPlate = values.foreignPlate === "on";
  return (
    <div>
      <div className="space-y-4">
        {plates.map((name, index) => (
          <PlateField
            key={name}
            id={`pass-${name}`}
            name={name}
            label={
              index > 0 ? (
                `Patente ${index + 1}`
              ) : (
                <>
                  Patente{" "}
                  <span className="font-normal text-muted">
                    {isCompany ? "(si la sabes)" : "(si viene en vehículo)"}
                  </span>
                </>
              )
            }
            placeholder={foreignPlate ? "AB123CD" : "BBCC-12"}
            value={values[name]}
            error={errors[name]}
            foreign={foreignPlate}
            onValueChange={(value) => change(name, value)}
            onBlur={() => validate(name)}
          />
        ))}
        {isCompany && plates.length < MAX_PASS_PLATES && (
          <button
            type="button"
            onClick={() => {
              // * Con la última, el botón desaparece: el foco va al campo que apareció.
              if (plates.length + 1 === MAX_PASS_PLATES)
                moveFocusIfLost(() => document.getElementById(`pass-${plateFields[plates.length]}`));
              onAddPlate();
            }}
            className={buttonClass("secondary", "sm")}
          >
            <PlusIcon aria-hidden className="h-4 w-4 shrink-0" />
            Otra patente
          </button>
        )}
      </div>
      <label className={checkRow}>
        <input
          type="checkbox"
          name="foreignPlate"
          checked={foreignPlate}
          onChange={(event) => onForeignChange(event.target.checked)}
          className={checkbox}
        />
        {isCompany ? "Patentes extranjeras" : "Patente extranjera"}
      </label>
    </div>
  );
}

type SkipCallProps = { checked: boolean; onChange: (checked: boolean) => void; term: BoothTerm };

/** Que la caseta deje entrar a la visita sin llamar, con lo que eso significa. */
export function PassSkipCallField({ checked, onChange, term }: SkipCallProps) {
  return (
    <div className="space-y-2">
      <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 font-semibold">
        <input
          type="checkbox"
          name="skipCall"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          aria-describedby={checked ? "pass-skip-call" : undefined}
          className={checkbox}
        />
        No me llamen cuando llegue
      </label>
      {checked && (
        <Alert severity="warning" id="pass-skip-call">
          {boothText(
            "La conserjería revisará su RUT y la dejará entrar sin llamarte; solo te llamará si llega otra persona u otro vehículo. Cuando ya esté adentro, te avisaremos en la app. Eres responsable de a quién le envías el QR.",
            term,
          )}
        </Alert>
      )}
    </div>
  );
}
