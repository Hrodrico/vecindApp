"use client";

import { OTHER_RECIPIENT, type ParcelFieldErrors, type ParcelFormFields } from "@/lib/parcels";
import { noResidentsText } from "@/lib/intercom";
import { ComboboxField } from "@/components/ui/ComboboxField";
import { SelectField, TextField } from "@/components/ui/FormField";
import type { Option, ParcelPersonOption } from "./types";

type Fields = Pick<ParcelFormFields, "unitId" | "recipient" | "recipientName">;

type Props = {
  idPrefix: string;
  units: Option[];
  people: ParcelPersonOption[];
  values: Fields;
  errors: Pick<ParcelFieldErrors, keyof Fields>;
  /** Cambia uno o varios campos a la vez (otra casa borra el destinatario). */
  onChange: (next: Partial<Fields>) => void;
  /** El condominio usa citófono para avisar a quien no tiene celular. */
  intercom?: boolean;
  onValidate: (field: keyof Fields, next?: Partial<Fields>) => void;
};

/** Casa y destinatario: al registrar y al corregir una encomienda. Los nombres son los de esa casa. */
export function RecipientFields({
  idPrefix,
  units,
  people,
  values,
  errors,
  intercom = false,
  onChange,
  onValidate,
}: Props) {
  const household = people.filter((person) => person.unitId === values.unitId);
  const holders = household.filter((person) => person.holder).map((person) => person.name);
  return (
    <>
      <ComboboxField
        id={`${idPrefix}-unit`}
        name="unitId"
        label="Vivienda"
        placeholder="Escribe el número, ej: 14"
        options={units}
        value={values.unitId}
        error={errors.unitId}
        clearLabel="Borrar la vivienda"
        emptyMessage="Ninguna vivienda coincide."
        onValueChange={(unitId) => {
          if (unitId !== values.unitId) onChange({ unitId, recipient: "", recipientName: "" });
        }}
        onBlur={(unitId) => onValidate("unitId", { unitId })}
      />
      <SelectField
        id={`${idPrefix}-recipient`}
        name="recipient"
        label="Para quién es"
        hint={values.unitId ? "El nombre de la etiqueta." : "Primero elige la vivienda."}
        disabled={!values.unitId}
        value={values.recipient}
        error={errors.recipient}
        onChange={(event) => onChange({ recipient: event.target.value })}
        onBlur={() => onValidate("recipient")}
      >
        <option value="" disabled>
          Elige el nombre
        </option>
        {household.map((person) => (
          <option key={person.id} value={person.id}>
            {person.name}
          </option>
        ))}
        <option value={OTHER_RECIPIENT}>Otra persona (no está en la lista)</option>
      </SelectField>
      {values.recipient === OTHER_RECIPIENT && (
        <TextField
          id={`${idPrefix}-recipient-name`}
          name="recipientName"
          label="Nombre en la etiqueta"
          autoComplete="off"
          hint={
            holders.length
              ? `Como no es de la casa, se avisa a ${holders.join(" y ")}.`
              : `La casa no tiene titulares en la app: ${noResidentsText(intercom)}.`
          }
          className="sm:col-span-2"
          value={values.recipientName}
          error={errors.recipientName}
          onChange={(event) => onChange({ recipientName: event.target.value })}
          onBlur={() => onValidate("recipientName")}
        />
      )}
    </>
  );
}
