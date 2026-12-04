"use client";

import { rutInput } from "@/lib/rut";
import { TextField, type TextFieldProps } from "./FormField";

type Props = Omit<TextFieldProps, "onChange" | "clearLabel"> & {
  /** Cada cambio, ya con el formato (controlado: con `value`; si no, guarda el suyo desde `defaultValue`). */
  onValueChange?: (value: string) => void;
  /** Pasaporte o documento de una persona extranjera: ahí sí van letras y no se formatea. */
  foreign?: boolean;
};

/**
 * Campo de RUT de toda la app: se formatea mientras se escribe ("123456785" → "12.345.678-5", `rutInput`)
 * y trae una X para borrarlo. Con `foreign` acepta un pasaporte tal como se escribe.
 * * La validación completa (dígito verificador) sigue en el esquema de cada formulario y en el servidor.
 */
export function RutField({ foreign = false, onValueChange, ...field }: Props) {
  return (
    <TextField
      {...field}
      clearLabel={foreign ? "Borrar el documento" : "Borrar el RUT"}
      onChange={(event) => {
        const next = foreign ? event.target.value : rutInput(event.target.value);
        if (field.value === undefined) event.currentTarget.value = next;
        onValueChange?.(next);
      }}
    />
  );
}
