"use client";

import { rutInput } from "@/lib/rut";
import { ClearableField, type ClearableFieldProps } from "./ClearableField";

type Props = Omit<ClearableFieldProps, "filter" | "clearLabel"> & {
  /** Pasaporte o documento de una persona extranjera: ahí sí van letras. */
  foreign?: boolean;
};

/**
 * Campo de RUT de toda la app: solo deja escribir números, puntos, guion y la K final (`rutInput`), y
 * trae una X para borrarlo de una vez y volver a escribir. Con `foreign` acepta un pasaporte.
 * * La validación completa (dígito verificador) sigue en el esquema de cada formulario y en el servidor.
 */
export function RutField({ foreign = false, ...field }: Props) {
  return (
    <ClearableField
      {...field}
      filter={foreign ? undefined : rutInput}
      clearLabel={foreign ? "Borrar el documento" : "Borrar el RUT"}
    />
  );
}
