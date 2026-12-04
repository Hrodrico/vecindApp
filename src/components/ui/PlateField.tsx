"use client";

import { plateInput } from "@/lib/plate";
import { TextField, type TextFieldProps } from "./FormField";

type Props = Omit<TextFieldProps, "onChange" | "clearLabel"> & {
  /** Cada cambio, ya con el formato (controlado: con `value`; si no, guarda el suyo desde `defaultValue`). */
  onValueChange?: (value: string) => void;
  /** Patente extranjera: sin formato fijo, solo letras y números. */
  foreign?: boolean;
};

/**
 * Campo de patente de toda la app: se formatea mientras se escribe ("bbcc12" → "BBCC-12", `plateInput`)
 * y trae una X para borrarlo. Con `foreign`, letras y números en mayúsculas, sin separadores.
 * * La validación completa sigue en el esquema de cada formulario y en el servidor (`normalizePlate`).
 */
export function PlateField({ foreign = false, onValueChange, ...field }: Props) {
  return (
    <TextField
      autoComplete="off"
      autoCapitalize="characters"
      {...field}
      clearLabel="Borrar la patente"
      onChange={(event) => {
        const next = plateInput(event.target.value, { foreign });
        if (field.value === undefined) event.currentTarget.value = next;
        onValueChange?.(next);
      }}
    />
  );
}
