"use client";

import { useActionState } from "react";
import { phoneInput } from "@/lib/contact";
import { nameInput, REQUIRED_MESSAGE } from "@/lib/form-schemas";
import { parsePerson, parseRelation, type PersonFieldErrors, type PersonFormFields } from "@/lib/residents";
import { SelectField, TextField } from "@/components/ui/FormField";
import { RutField } from "@/components/ui/RutField";
import { FormMessage } from "@/components/ui/FormMessage";
import { useValidatedFields } from "@/components/ui/useValidatedFields";
import type { Option, ResidentAction } from "./types";

type Fields = PersonFormFields & { relation: string };
type Field = keyof Fields;

type Props = {
  /** Recibe los campos y `extra`. */
  action: ResidentAction;
  /** Datos fijos del formulario, ej: `{ intent: "update", personId, unitId }`. */
  extra: Record<string, string>;
  /** Valores iniciales (vacíos para una persona nueva). */
  initial: Fields;
  roleOptions: Option[];
  /** Sin ellas, una persona sin vivienda (personal): no se pregunta la relación. */
  relationOptions?: Option[];
  /** Si no se puede cambiar el perfil (ej: es el tuyo), por qué. */
  roleLockedReason?: string;
  submitLabel: string;
  /** Prefijo de los ids, para que varios formularios convivan en la página. */
  idPrefix: string;
};

/**
 * Datos de una persona y, si tiene vivienda, su relación con ella. Valida cada campo al salir de él con el mismo
 * esquema que el servidor (lib/residents.ts). El correo es lo que le permite ingresar con su código.
 */
export function PersonForm({
  action,
  extra,
  initial,
  roleOptions,
  relationOptions,
  roleLockedReason,
  submitLabel,
  idPrefix,
}: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  const check = (values: Fields): Partial<Record<Field, string>> => {
    const parsed = parsePerson(values);
    const errors: PersonFieldErrors & { relation?: string } = parsed.ok ? {} : { ...parsed.fieldErrors };
    if (relationOptions && !parseRelation(values.relation))
      errors.relation = values.relation ? "Elige la relación con la vivienda." : REQUIRED_MESSAGE;
    return errors;
  };
  const { values, setValues, errors, validate, change, submitTo } = useValidatedFields<Fields, Field>(
    initial,
    check,
    state,
  );
  const foreign = values.foreignDocument === "on";
  const id = (field: Field) => `${idPrefix}-${field}`;

  return (
    <form onSubmit={submitTo(formAction, extra)} noValidate className="space-y-4">
      <TextField
        id={id("name")}
        name="name"
        label="Nombre completo"
        autoComplete="off"
        value={values.name}
        error={errors.name}
        onChange={(e) => change("name", nameInput(e.target.value))}
        onBlur={() => validate("name")}
      />
      <TextField
        id={id("email")}
        name="email"
        type="email"
        inputMode="email"
        autoComplete="off"
        label={
          <>
            Correo <span className="font-normal text-muted">(para ingresar a la app)</span>
          </>
        }
        hint="Sin correo queda registrada, pero no puede ingresar."
        value={values.email}
        error={errors.email}
        onChange={(e) => change("email", e.target.value)}
        onBlur={() => validate("email")}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id={id("phone")}
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          label={
            <>
              Celular <span className="font-normal text-muted">(opcional)</span>
            </>
          }
          placeholder="9 1234 5678"
          clearLabel="Borrar el celular"
          value={values.phone}
          error={errors.phone}
          onChange={(e) => change("phone", phoneInput(e.target.value))}
          onBlur={() => validate("phone")}
        />
        <div>
          {/* * RUT o, si es extranjera sin RUT chileno (ej: residente temporal), su pasaporte o documento. */}
          <RutField
            id={id("rut")}
            name="rut"
            autoComplete="off"
            label={
              <>
                {foreign ? "Pasaporte o documento" : "RUT"} <span className="font-normal text-muted">(opcional)</span>
              </>
            }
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
              onChange={(e) => {
                const next = { ...values, foreignDocument: e.target.checked ? "on" : "" };
                setValues(next);
                if (values.rut) validate("rut", next);
              }}
              className="h-5 w-5 accent-primary"
            />
            Es extranjero (sin RUT chileno)
          </label>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {relationOptions && (
          <SelectField
            id={id("relation")}
            name="relation"
            label="Relación con la vivienda"
            value={values.relation}
            error={errors.relation}
            onChange={(e) => change("relation", e.target.value)}
            onBlur={() => validate("relation")}
          >
            {relationOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectField>
        )}
        <SelectField
          id={id("role")}
          name="role"
          label="Perfil en la app"
          hint={roleLockedReason}
          disabled={Boolean(roleLockedReason)}
          value={values.role}
          error={errors.role}
          onChange={(e) => change("role", e.target.value)}
          onBlur={() => validate("role")}
        >
          {roleOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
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
