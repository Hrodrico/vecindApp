"use client";

import { useRef, useState } from "react";
import { CloseIcon } from "./icons";
import { TextField, type TextFieldProps } from "./FormField";

export type ClearableFieldProps = Omit<TextFieldProps, "value" | "defaultValue" | "onChange" | "trailing" | "ref"> & {
  /** Controlado (con `onValueChange`); sin `value`, guarda el suyo desde `defaultValue`. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Filtra lo que se escribe (ej: `rutInput`, `nameInput`). */
  filter?: (value: string) => string;
  /** Nombre accesible de la X, ej: "Borrar el nombre". */
  clearLabel: string;
};

/** Botón X dentro de un campo: borra el texto y deja el cursor ahí para volver a escribir. */
export function ClearButton({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <button
      type="button"
      onClick={onClear}
      aria-label={label}
      className="flex h-10 w-10 items-center justify-center rounded-full text-muted transition hover:bg-surface hover:text-foreground"
    >
      <CloseIcon className="h-4 w-4" />
    </button>
  );
}

/** Campo de texto con una X para borrarlo de una vez (aparece cuando tiene texto). */
export function ClearableField({
  value,
  defaultValue = "",
  onValueChange,
  filter = (text) => text,
  clearLabel,
  ...field
}: ClearableFieldProps) {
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
      onChange={(e) => update(filter(e.target.value))}
      trailing={
        current ? (
          <ClearButton
            label={clearLabel}
            onClear={() => {
              update("");
              inputRef.current?.focus();
            }}
          />
        ) : null
      }
    />
  );
}
