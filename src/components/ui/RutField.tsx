"use client";

import { useRef, useState } from "react";
import { rutInput } from "@/lib/rut";
import { CloseIcon } from "./icons";
import { TextField, type TextFieldProps } from "./FormField";

type Props = Omit<TextFieldProps, "value" | "defaultValue" | "onChange" | "trailing" | "ref"> & {
  /** Controlado (con `onValueChange`); sin `value`, guarda el suyo desde `defaultValue`. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Pasaporte o documento de una persona extranjera: ahí sí van letras. */
  foreign?: boolean;
};

/**
 * Campo de RUT de toda la app: solo deja escribir números, puntos, guion y la K final (`rutInput`), y
 * trae una X para borrarlo de una vez y volver a escribir. Con `foreign` acepta un pasaporte.
 * * La validación completa (dígito verificador) sigue en el esquema de cada formulario y en el servidor.
 */
export function RutField({ value, defaultValue = "", onValueChange, foreign = false, ...field }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [own, setOwn] = useState(defaultValue);
  const current = value ?? own;
  const update = (next: string) => {
    if (value === undefined) setOwn(next);
    onValueChange?.(next);
  };

  return (
    <TextField
      {...field}
      ref={inputRef}
      value={current}
      onChange={(e) => update(foreign ? e.target.value : rutInput(e.target.value))}
      trailing={
        current ? (
          <button
            type="button"
            onClick={() => {
              update("");
              inputRef.current?.focus();
            }}
            aria-label={foreign ? "Borrar el documento" : "Borrar el RUT"}
            className="flex h-10 w-10 items-center justify-center rounded-full text-muted transition hover:bg-surface hover:text-foreground"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        ) : null
      }
    />
  );
}
