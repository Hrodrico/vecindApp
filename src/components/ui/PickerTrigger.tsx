import type { FormEvent, ReactNode, RefObject } from "react";
import { isFirstInvalid } from "./first-invalid";
import { controlClass, describedBy } from "./FormField";
import { CalendarIcon } from "./icons";

type Props = {
  id: string;
  name?: string;
  /** Lo que se envía ("AAAA-MM-DD" o "AAAA-MM"); vacío, sin elegir. */
  value: string;
  /** El valor escrito para leer; sin él se ve `placeholder`. */
  text: ReactNode;
  placeholder: string;
  error?: string;
  hint?: ReactNode;
  required: boolean;
  disabled: boolean;
  open: boolean;
  buttonRef: RefObject<HTMLButtonElement | null>;
  onToggle: () => void;
  onInvalid: (event: FormEvent<HTMLInputElement>) => void;
  className?: string;
};

/**
 * El botón de `DateField` y `MonthField`, que se ve como un campo y abre su ventana, y el campo oculto que lleva el
 * valor en el formulario.
 */
export function PickerTrigger({
  id,
  name,
  value,
  text,
  placeholder,
  error,
  hint,
  required,
  disabled,
  open,
  buttonRef,
  onToggle,
  onInvalid,
  className = "",
}: Props) {
  return (
    <div className="relative">
      <button
        ref={buttonRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-describedby={[`${id}-value`, describedBy(id, error, hint)].filter(Boolean).join(" ")}
        data-value={value}
        data-focus-for={name}
        onClick={onToggle}
        className={`${controlClass(error)} ${className} flex items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60`}
      >
        <span id={`${id}-value`} className={`truncate ${text ? "" : "text-muted"}`}>
          {text || placeholder}
        </span>
        <CalendarIcon className="h-5 w-5 shrink-0 text-muted" />
      </button>
      {name && (
        // * Lleva el valor en el formulario y, si es obligatorio, lo valida el navegador (con el error de la app).
        <input
          tabIndex={-1}
          aria-hidden
          name={name}
          value={value}
          required={required}
          disabled={disabled}
          onChange={() => {}}
          onInvalid={(event) => {
            onInvalid(event);
            // * El campo oculto no se ve: el foco va al botón, pero solo si es el primer error del formulario.
            if (isFirstInvalid(event.currentTarget)) buttonRef.current?.focus();
          }}
          className="sr-only"
        />
      )}
    </div>
  );
}
