"use client";

import { useRef, useState, type ReactNode } from "react";
import { formatDateValue } from "@/lib/datetime";
import { buttonClass } from "./button-styles";
import { Calendar, deviceToday } from "./Calendar";
import { FieldText, labelClass } from "./FormField";
import { PickerPopover } from "./PickerPopover";
import { PickerTrigger } from "./PickerTrigger";
import { useRequiredField } from "./useRequiredField";

type Props = {
  id: string;
  /** Nombre en el formulario: va en un campo oculto con el día "AAAA-MM-DD", como un `<input type="date">`. */
  name?: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  className?: string;
  /** Controlado ("AAAA-MM-DD" o vacío) o, sin `value`, el día con que parte. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Al cerrar el calendario sin elegir (para validar el campo, como al salir de uno de texto). */
  onBlur?: () => void;
  min?: string;
  max?: string;
  /** Hoy en la zona del condominio, "AAAA-MM-DD". */
  today?: string;
  required?: boolean;
  disabled?: boolean;
  /** Lo que dice el campo vacío. */
  placeholder?: string;
};

/**
 * Campo de fecha, igual en toda la app: se ve como los demás campos, con el día escrito ("lun 15 dic 2026") y el
 * calendario, y al tocarlo abre el calendario del tema en una ventana, en el celular y en el computador.
 * * Reemplaza al `<input type="date">`: el del navegador se ve distinto en cada uno y no sigue el tema.
 */
export function DateField({
  id,
  name,
  label,
  hint,
  error,
  className,
  value,
  defaultValue,
  onValueChange,
  onBlur,
  min,
  max,
  today,
  required = false,
  disabled = false,
  placeholder = "Elegir un día",
}: Props) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = value ?? inner;
  const [open, setOpen] = useState(false);
  const field = useRequiredField(error);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const text = formatDateValue(current, "es-CL");
  // * "lun" y "15 dic 2026": el día de la semana se oculta si el campo es angosto (dos campos lado a lado en el celular).
  const [weekday, ...date] = text.split(" ");
  const todayValue = today ?? deviceToday();
  const todayAllowed = (!min || todayValue >= min) && (!max || todayValue <= max);

  function choose(next: string) {
    setInner(next);
    field.clear();
    onValueChange?.(next);
    setOpen(false);
    trigger.current?.focus();
  }

  function dismiss(byKey: boolean) {
    setOpen(false);
    if (byKey) trigger.current?.focus();
    onBlur?.();
  }

  return (
    // * Nunca más angosto que "15 dic 2026": en una columna que se ajusta al contenido, el texto que se corta con "…"
    // * dejaba el campo solo con el ícono.
    <div ref={root} className={`min-w-38 ${className ?? ""}`}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <PickerTrigger
        id={id}
        name={name}
        value={current}
        text={
          text && (
            <>
              <span className="hidden @[11.5rem]:inline">{weekday} </span>
              {date.join(" ")}
            </>
          )
        }
        placeholder={placeholder}
        error={field.error}
        hint={hint}
        required={required}
        disabled={disabled}
        open={open}
        buttonRef={trigger}
        onToggle={() => (open ? dismiss(false) : setOpen(true))}
        onInvalid={field.onInvalid}
        className="@container"
      />
      <PickerPopover open={open} onClose={dismiss} anchorRef={trigger} rootRef={root} label="Elegir el día">
        <Calendar value={current} onSelect={choose} min={min} max={max} today={todayValue} autoFocus />
        <div className="mt-2 flex justify-between gap-2 border-t border-border pt-3">
          <button
            type="button"
            disabled={!todayAllowed}
            onClick={() => choose(todayValue)}
            className={buttonClass("secondary", "sm")}
          >
            Hoy
          </button>
          {!required && current && (
            <button type="button" onClick={() => choose("")} className={buttonClass("secondary", "sm")}>
              Borrar
            </button>
          )}
        </div>
      </PickerPopover>
      <FieldText id={id} error={field.error} hint={hint} />
    </div>
  );
}
