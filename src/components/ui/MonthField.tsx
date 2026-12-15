"use client";

import { useRef, useState, type ReactNode } from "react";
import { formatMonthValue } from "@/lib/datetime";
import { buttonClass } from "./button-styles";
import { controlClass, describedBy, FieldText, labelClass } from "./FormField";
import { CalendarIcon } from "./icons";
import { MonthGrid, type MonthOf } from "./MonthGrid";
import { PickerPopover } from "./PickerPopover";
import { useRequiredField } from "./useRequiredField";

type Props = {
  id: string;
  /** Nombre en el formulario: va en un campo oculto con el mes "AAAA-MM", como un `<input type="month">`. */
  name?: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  className?: string;
  /** Controlado ("AAAA-MM" o vacío). */
  value: string;
  onValueChange: (value: string) => void;
  /** Al cerrar la ventana sin elegir (para validar el campo, como al salir de uno de texto). */
  onBlur?: () => void;
  /** Primer y último mes que se pueden elegir, "AAAA-MM". */
  min?: string;
  max?: string;
  /** Este mes en la zona del condominio, "AAAA-MM" (sin él, el del dispositivo). */
  current?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
};

const pad = (n: number) => String(n).padStart(2, "0");

function monthOf(value: string | undefined): MonthOf | undefined {
  const match = value ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value) : null;
  return match ? { year: Number(match[1]), month: Number(match[2]) - 1 } : undefined;
}

function deviceMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
}

/**
 * Campo de mes y año, igual en toda la app: se ve como `DateField` ("Marzo 2023") y al tocarlo abre los 12 meses
 * con flechas para el año, la misma grilla que se abre al tocar el mes del calendario. Para fechas sin día
 * (ej: el nacimiento aproximado de una mascota).
 * * Reemplaza al `<input type="month">`, que Safari y Firefox ni siquiera muestran como un calendario.
 */
export function MonthField({
  id,
  name,
  label,
  hint,
  error,
  className,
  value,
  onValueChange,
  onBlur,
  min,
  max,
  current,
  required = false,
  disabled = false,
  placeholder = "Elegir un mes",
}: Props) {
  const [open, setOpen] = useState(false);
  const field = useRequiredField(error);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const text = formatMonthValue(value, "es-CL");
  const thisMonth = current ?? deviceMonth();
  const selected = monthOf(value);
  // * Sin mes elegido, parte en este mes (o en el último que se puede elegir).
  const start = selected ?? monthOf(max && thisMonth > max ? max : min && thisMonth < min ? min : thisMonth)!;

  function choose(next: string) {
    field.clear();
    onValueChange(next);
    setOpen(false);
    trigger.current?.focus();
  }

  function dismiss(byKey: boolean) {
    setOpen(false);
    if (byKey) trigger.current?.focus();
    onBlur?.();
  }

  return (
    <div ref={root} className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <div className="relative">
        <button
          ref={trigger}
          id={id}
          type="button"
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-describedby={[`${id}-value`, describedBy(id, field.error, hint)].filter(Boolean).join(" ")}
          data-value={value}
          data-focus-for={name}
          onClick={() => (open ? dismiss(false) : setOpen(true))}
          className={`${controlClass(field.error)} flex items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60`}
        >
          <span id={`${id}-value`} className={`truncate ${text ? "" : "text-muted"}`}>
            {text || placeholder}
          </span>
          <CalendarIcon className="h-5 w-5 shrink-0 text-muted" />
        </button>
        {name && (
          // * Lleva el mes en el formulario y, si es obligatorio, lo valida el navegador (con el error de la app).
          <input
            tabIndex={-1}
            aria-hidden
            name={name}
            value={value}
            required={required}
            disabled={disabled}
            onChange={() => {}}
            onInvalid={(event) => {
              field.onInvalid(event);
              trigger.current?.focus();
            }}
            className="sr-only"
          />
        )}
      </div>
      <PickerPopover open={open} onClose={dismiss} anchorRef={trigger} rootRef={root} label="Elegir el mes">
        <MonthGrid
          shown={start}
          selected={selected}
          current={monthOf(thisMonth)}
          min={min && `${min}-01`}
          max={max && `${max}-01`}
          onChoose={(month) => choose(`${month.year}-${pad(month.month + 1)}`)}
        />
        {!required && value && (
          <div className="mt-2 flex justify-end border-t border-border pt-3">
            <button type="button" onClick={() => choose("")} className={buttonClass("secondary", "sm")}>
              Borrar
            </button>
          </div>
        )}
      </PickerPopover>
      <FieldText id={id} error={field.error} hint={hint} />
    </div>
  );
}
