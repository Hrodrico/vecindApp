"use client";

import { useActionState } from "react";
import { nameInput } from "@/lib/form-schemas";
import {
  parseFrequentVisitor,
  type FrequentVisitorField,
  type FrequentVisitorFieldErrors,
  type FrequentVisitorFormFields,
} from "@/lib/frequent-visitors";
import { ComboboxField } from "@/components/ui/ComboboxField";
import { SelectField, TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";
import { PlateField } from "@/components/ui/PlateField";
import { RutField } from "@/components/ui/RutField";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import { Alert } from "@/components/ui/Alert";
import { boothText, DEFAULT_BOOTH_TERM, type BoothTerm } from "@/lib/booth-terms";

type Option = { value: string; label: string };

/** Resultado de pedir o cargar una visita frecuente; con el error de cada campo. */
export type FrequentVisitorFormState =
  | { status: "idle" }
  | { status: "error"; message: string; fieldErrors?: FrequentVisitorFieldErrors }
  | { status: "success"; message: string };

type Props = {
  /** Recibe los campos de `FrequentVisitorFormFields`. */
  action: (state: FrequentVisitorFormState, formData: FormData) => Promise<FrequentVisitorFormState>;
  /** Vivienda fija (la del vecino) o, para la administración, la lista para elegirla. */
  unit: { id: string } | { options: Option[] };
  relationOptions: Option[];
  /** Aviso al inicio del formulario, ej: "Queda pendiente hasta que la administración la apruebe." */
  hint?: string;
  submitLabel: string;
  /** Prefijo de los ids, para que varios formularios convivan en la página. */
  idPrefix: string;
  /** Cómo llama el condominio al personal de la caseta (conserje o guardia). */
  term?: BoothTerm;
};

const empty: FrequentVisitorFormFields = {
  unitId: "",
  firstName: "",
  lastName: "",
  rut: "",
  foreignDocument: "",
  relation: "",
  plate: "",
  foreignPlate: "",
};

/**
 * Agregar una visita frecuente: nombre, apellido y RUT (o pasaporte) para que conserjería la identifique;
 * relación y patente, opcionales. Valida cada campo al salir de él con el mismo esquema que el servidor.
 */
export function FrequentVisitorForm({
  action,
  unit,
  relationOptions,
  hint,
  submitLabel,
  idPrefix,
  term = DEFAULT_BOOTH_TERM,
}: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  const fixedUnit = "id" in unit ? unit.id : "";
  const unitIds = "id" in unit ? [unit.id] : unit.options.map((option) => option.value);
  const check = (values: FrequentVisitorFormFields) => {
    const parsed = parseFrequentVisitor(values, { unitIds });
    return parsed.ok ? {} : parsed.fieldErrors;
  };
  const { values, setValues, errors, validate, change, submitTo } = useValidatedFields<
    FrequentVisitorFormFields,
    FrequentVisitorField
  >({ ...empty, unitId: fixedUnit }, check, state);
  const foreign = values.foreignDocument === "on";
  const foreignPlate = values.foreignPlate === "on";
  const id = (field: FrequentVisitorField) => `${idPrefix}-${field}`;
  const toggle = (name: "foreignDocument" | "foreignPlate", related: FrequentVisitorField, checked: boolean) => {
    const next = { ...values, [name]: checked ? "on" : "" };
    setValues(next);
    if (values[related]) validate(related, next);
  };

  return (
    <form onSubmit={submitTo(formAction)} noValidate className="space-y-4">
      {hint && <Alert severity="info">{hint}</Alert>}
      {"options" in unit && (
        <ComboboxField
          id={id("unitId")}
          name="unitId"
          label="Vivienda"
          options={unit.options}
          value={values.unitId}
          onValueChange={(value) => change("unitId", value)}
          onBlur={(value) => validate("unitId", { ...values, unitId: value })}
          error={errors.unitId}
          placeholder="Escribe el número, ej: 14"
          clearLabel="Borrar la vivienda"
          emptyMessage="Ninguna vivienda con ese número"
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id={id("firstName")}
          name="firstName"
          label="Nombre"
          autoComplete="off"
          value={values.firstName}
          error={errors.firstName}
          onChange={(e) => change("firstName", nameInput(e.target.value))}
          onBlur={() => validate("firstName")}
        />
        <TextField
          id={id("lastName")}
          name="lastName"
          label="Apellido"
          autoComplete="off"
          value={values.lastName}
          error={errors.lastName}
          onChange={(e) => change("lastName", nameInput(e.target.value))}
          onBlur={() => validate("lastName")}
        />
      </div>
      <div>
        <RutField
          id={id("rut")}
          name="rut"
          autoComplete="off"
          label={foreign ? "Pasaporte o documento" : "RUT"}
          hint={boothText("Conserjería la identifica con su cédula.", term)}
          placeholder={foreign ? "AAB123456" : "12.345.678-5"}
          value={values.rut}
          error={errors.rut}
          foreign={foreign}
          onValueChange={(value) => change("rut", value)}
          onBlur={() => validate("rut")}
        />
        <label className="mt-2 flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="foreignDocument"
            checked={foreign}
            onChange={(e) => toggle("foreignDocument", "rut", e.target.checked)}
            className="h-5 w-5 accent-primary"
          />
          Es extranjero (sin RUT chileno)
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id={id("relation")}
          name="relation"
          label={
            <>
              Relación <span className="font-normal text-muted">(opcional)</span>
            </>
          }
          value={values.relation}
          error={errors.relation}
          onChange={(e) => change("relation", e.target.value)}
          onBlur={() => validate("relation")}
        >
          <option value="">Prefiero no decirla</option>
          {relationOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
        <div>
          <PlateField
            id={id("plate")}
            name="plate"
            label={
              <>
                Patente <span className="font-normal text-muted">(opcional)</span>
              </>
            }
            placeholder={foreignPlate ? "AB123CD" : "BBCC-12"}
            value={values.plate}
            error={errors.plate}
            foreign={foreignPlate}
            onValueChange={(value) => change("plate", value)}
            onBlur={() => validate("plate")}
          />
          <label className="mt-2 flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="foreignPlate"
              checked={foreignPlate}
              onChange={(e) => toggle("foreignPlate", "plate", e.target.checked)}
              className="h-5 w-5 accent-primary"
            />
            Patente extranjera
          </label>
        </div>
      </div>
      <FormMessage state={state} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        {pending ? "Guardando…" : submitLabel}
      </button>
    </form>
  );
}
