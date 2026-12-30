import {
  MAX_PACKAGES,
  MAX_PARCEL_DESCRIPTION,
  OTHER_COURIER,
  OTHER_RECIPIENT,
  type ParcelField,
  type ParcelFieldErrors,
  type ParcelFormFields,
} from "@/lib/parcels";
import type { ParcelCourier } from "@/types/site";
import { SelectField, TextField } from "@/components/ui/FormField";
import { optional } from "./optional-label";

type Props = {
  values: ParcelFormFields;
  errors: ParcelFieldErrors;
  couriers: ParcelCourier[];
  onChange: (field: ParcelField, value: string) => void;
  onUpdate: (fields: Partial<ParcelFormFields>) => void;
  onValidate: (field: ParcelField) => void;
};

/** De qué empresa, cuántos paquetes y cómo es. */
export function ParcelDetailFields({ values, errors, couriers, onChange, onUpdate, onValidate }: Props) {
  const letter = values.letter === "on";
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id="parcel-courier"
          name="courier"
          label="Empresa"
          value={values.courier}
          error={errors.courier}
          onChange={(event) => onUpdate({ courier: event.target.value, courierOther: "" })}
          onBlur={() => onValidate("courier")}
        >
          <option value="" disabled>
            Elige la empresa
          </option>
          {couriers.map((courier) => (
            <option key={courier.id} value={courier.id}>
              {courier.label}
            </option>
          ))}
          <option value={OTHER_COURIER}>Otra</option>
        </SelectField>
        <TextField
          id="parcel-packages"
          name="packages"
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_PACKAGES}
          label={letter ? "Cartas" : "Paquetes"}
          hint={values.recipient === OTHER_RECIPIENT ? undefined : `${letter ? "Las" : "Los"} que vienen a ese nombre.`}
          value={values.packages}
          error={errors.packages}
          onChange={(event) => onChange("packages", event.target.value)}
          onBlur={() => onValidate("packages")}
        />
        {values.courier === OTHER_COURIER && (
          <TextField
            id="parcel-courier-other"
            name="courierOther"
            label="¿Qué empresa?"
            autoComplete="off"
            value={values.courierOther}
            error={errors.courierOther}
            onChange={(event) => onChange("courierOther", event.target.value)}
            onBlur={() => onValidate("courierOther")}
          />
        )}
        <TextField
          id="parcel-description"
          name="description"
          label={optional("Cómo es")}
          placeholder={letter ? "Ej: Sobre de un banco" : "Ej: Caja mediana"}
          autoComplete="off"
          maxLength={MAX_PARCEL_DESCRIPTION}
          className={values.courier === OTHER_COURIER ? undefined : "sm:col-span-2"}
          value={values.description}
          error={errors.description}
          onChange={(event) => onChange("description", event.target.value)}
        />
      </div>

      {!letter && (
        <div className="flex flex-wrap gap-x-6">
          {(
            [
              ["fragile", "Frágil"],
              ["refrigerated", "Refrigerada"],
            ] as const
          ).map(([name, label]) => (
            <label key={name} className="flex min-h-11 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                name={name}
                checked={values[name] === "on"}
                onChange={(event) => onChange(name, event.target.checked ? "on" : "")}
                className="h-5 w-5 accent-primary"
              />
              {label}
            </label>
          ))}
        </div>
      )}
    </>
  );
}
