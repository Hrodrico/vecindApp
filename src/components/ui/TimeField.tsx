"use client";

import { useRef, useState, type ReactNode } from "react";
import { REQUIRED_MESSAGE } from "@/lib/form-schemas";
import { completeTime, TIME_PATTERN, timeInput } from "@/lib/datetime";
import { buttonClass } from "./button-styles";
import { isFirstInvalid } from "./first-invalid";
import { controlClass, describedBy, FieldText, labelClass } from "./FormField";
import { ClockIcon } from "./icons";
import { PickerPopover } from "./PickerPopover";
import { Tooltip } from "./Tooltip";

type Props = {
  id: string;
  name?: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  className?: string;
  /** Controlado ("HH:MM" o vacío) o, sin `value`, la hora con que parte. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  onBlur?: () => void;
  required?: boolean;
  disabled?: boolean;
};

export const TIME_FORMAT_MESSAGE = "Escribe la hora en 24 horas, ej: 14:30.";
const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0"));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));

/** Opción de la grilla de horas o minutos: 44 px, la elegida con el color principal (como el día del calendario). */
function optionClass(chosen: boolean) {
  return `grid h-11 w-11 place-items-center rounded-full font-mono text-base transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
    chosen ? "bg-primary font-semibold text-primary-foreground" : "hover:bg-accent/15"
  }`;
}

/**
 * Campo de hora, igual en toda la app y con el diseño de `DateField`: siempre en 24 horas (el del navegador a
 * veces muestra a.m./p.m.). Se escribe rápido ("1430" queda "14:30", con el teclado de números en el celular)
 * o, con el reloj, se elige la hora y los minutos de a 5 en una ventana. Escrita, la hora sirve con cualquier minuto.
 */
export function TimeField({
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
  required = false,
  disabled = false,
}: Props) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = value ?? inner;
  const [native, setNative] = useState<string>();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const minutesGroup = useRef<HTMLDivElement>(null);
  const shown = error ?? native;
  const [hours, minutes] = current.split(":");
  const fullHour = hours?.length === 2 ? hours : "00";

  function set(next: string) {
    setInner(next);
    setNative(undefined);
    onValueChange?.(next);
  }

  function close(byKey: boolean) {
    setOpen(false);
    if (byKey) input.current?.focus();
  }

  return (
    <div ref={root} className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <div className="relative">
        <input
          ref={input}
          id={id}
          name={name}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="hh:mm"
          maxLength={5}
          pattern={TIME_PATTERN}
          required={required}
          disabled={disabled}
          value={current}
          aria-invalid={shown ? true : undefined}
          aria-describedby={describedBy(id, shown, hint)}
          onChange={(event) => set(timeInput(event.target.value))}
          onBlur={() => {
            const done = completeTime(current);
            // * Si se completó ("14" → "14:00"), valida el cambio quien lo recibe; si no, como al salir de un campo.
            if (done !== current) set(done);
            else onBlur?.();
          }}
          onInvalid={(event) => {
            event.preventDefault();
            const field = event.currentTarget;
            setNative(field.validity.valueMissing ? REQUIRED_MESSAGE : TIME_FORMAT_MESSAGE);
            if (isFirstInvalid(field)) field.focus();
          }}
          className={`${controlClass(shown)} pr-12 font-mono`}
        />
        <div className="absolute inset-y-0 right-0 flex items-center pr-1">
          <Tooltip label="Elegir la hora">
            <button
              type="button"
              disabled={disabled}
              aria-label="Elegir la hora"
              aria-haspopup="dialog"
              aria-expanded={open}
              onClick={() => setOpen((was) => !was)}
              className="grid h-10 w-10 place-items-center rounded-full text-muted transition hover:bg-accent/15 hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed"
            >
              <ClockIcon className="h-5 w-5" />
            </button>
          </Tooltip>
        </div>
      </div>
      <PickerPopover open={open} onClose={close} anchorRef={input} rootRef={root} label="Elegir la hora">
        <div className="w-[17rem] space-y-3">
          <div role="group" aria-label="Hora">
            <div className="mb-1 flex min-h-6 items-center justify-between gap-2">
              <p className="text-xs font-semibold text-muted">Hora</p>
              {!required && current && (
                <button
                  type="button"
                  onClick={() => {
                    set("");
                    close(true);
                  }}
                  className={`${buttonClass("secondary", "sm")} -my-2`}
                >
                  Borrar
                </button>
              )}
            </div>
            <div className="grid grid-cols-6 gap-0.5">
              {HOURS.map((hour) => (
                <button
                  key={hour}
                  type="button"
                  aria-pressed={hour === hours}
                  // * El foco parte en la hora elegida (o en la primera), para seguir con el teclado.
                  autoFocus={hour === fullHour}
                  onClick={() => {
                    set(`${hour}:${minutes?.length === 2 ? minutes : "00"}`);
                    minutesGroup.current?.querySelector("button")?.focus();
                  }}
                  className={optionClass(hour === hours)}
                >
                  {hour}
                </button>
              ))}
            </div>
          </div>
          <div ref={minutesGroup} role="group" aria-label="Minutos">
            <p className="mb-1 text-xs font-semibold text-muted">Minutos</p>
            <div className="grid grid-cols-6 gap-0.5">
              {MINUTES.map((minute) => (
                <button
                  key={minute}
                  type="button"
                  aria-pressed={minute === minutes}
                  aria-label={`${fullHour}:${minute}`}
                  onClick={() => {
                    set(`${fullHour}:${minute}`);
                    close(true);
                  }}
                  className={optionClass(minute === minutes)}
                >
                  {minute}
                </button>
              ))}
            </div>
          </div>
        </div>
      </PickerPopover>
      <FieldText id={id} error={shown} hint={hint} />
    </div>
  );
}
