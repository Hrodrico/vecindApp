"use client";

import { useEffect, useRef, useState, type InputHTMLAttributes, type Ref } from "react";
import { CloseIcon } from "./icons";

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

export type ClearableInputProps = InputHTMLAttributes<HTMLInputElement> & {
  ref?: Ref<HTMLInputElement>;
  /** Nombre accesible de la X, ej: "Borrar el RUT". */
  clearLabel?: string;
  /** Clases del contenedor (el campo va dentro, a lo ancho). */
  wrapperClassName?: string;
};

/**
 * Campo de texto con una X para borrarlo de una vez, que aparece cuando tiene texto. Sirve controlado o
 * no: la X escribe "" como si la persona lo hubiera borrado, así corre el `onChange` de siempre.
 * * Todo campo de una línea de la app la lleva (`TextField` la usa por defecto); los textarea no.
 */
export function ClearableInput({
  ref,
  clearLabel = "Borrar lo escrito",
  wrapperClassName = "",
  className = "",
  onChange,
  ...input
}: ClearableInputProps) {
  const inner = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState(String(input.defaultValue ?? "") !== "");
  const hasText = input.value !== undefined ? String(input.value) !== "" : typed;

  // * React vacía los formularios no controlados al terminar una acción (form.reset): la X se va también.
  useEffect(() => {
    const form = inner.current?.form;
    if (!form) return;
    const onReset = () => queueMicrotask(() => setTyped((inner.current?.value ?? "") !== ""));
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  function clear() {
    const field = inner.current;
    if (!field) return;
    // * Con el setter nativo y un evento input, React lo toma como si la persona lo hubiera borrado.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(field, "");
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.focus();
  }

  return (
    <div className={`relative ${wrapperClassName}`}>
      <input
        {...input}
        ref={(element) => {
          inner.current = element;
          if (typeof ref === "function") ref(element);
          else if (ref) ref.current = element;
        }}
        onChange={(event) => {
          setTyped(event.target.value !== "");
          onChange?.(event);
        }}
        // * Sin la X nativa de los campos de búsqueda: quedarían dos.
        className={`${className} pr-12 [&::-webkit-search-cancel-button]:appearance-none`}
      />
      {hasText && !input.disabled && !input.readOnly && (
        <div className="absolute inset-y-0 right-0 flex items-center pr-1">
          <ClearButton label={clearLabel} onClear={clear} />
        </div>
      )}
    </div>
  );
}
