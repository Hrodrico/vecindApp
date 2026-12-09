"use client";

import { useActionState } from "react";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { SelectField, TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";

type Props = {
  pinLength: number;
  pinLengths: readonly number[];
  /** "08:00", "20:00". */
  shiftTimes: string[];
  /** Cuántos horarios se pueden indicar. */
  maxShiftTimes: number;
  /** Recibe `pinLength` y un `shiftTime` por cada horario (los vacíos se ignoran). */
  action: ResultAction;
};

/**
 * Largo del PIN y horarios de cambio de turno: el turno de cada conserje termina solo en el próximo cambio, así
 * quien llega no trabaja con el nombre del anterior.
 */
export function ConciergeSettingsForm({ pinLength, pinLengths, shiftTimes, maxShiftTimes, action }: Props) {
  const [state, formAction, pending] = useActionState(action, idle);
  const slots = Array.from({ length: maxShiftTimes }, (_, i) => shiftTimes[i] ?? "");

  return (
    <form action={formAction} className="space-y-4">
      <SelectField
        id="concierge-pin-length"
        name="pinLength"
        label="Largo del PIN"
        hint="Al cambiarlo se borran los PIN: cada conserje crea uno nuevo en su próximo turno."
        defaultValue={String(pinLength)}
        className="max-w-xs"
        required
      >
        {pinLengths.map((length) => (
          <option key={length} value={String(length)}>
            {length} dígitos
          </option>
        ))}
      </SelectField>
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">Horarios de cambio de turno</legend>
        <p id="concierge-shift-times-hint" className="mb-2 text-sm text-muted">
          A esa hora se cierra el turno y quien llega se identifica. Deja vacíos los que no uses.
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {slots.map((time, i) => (
            <TextField
              key={i}
              id={`concierge-shift-time-${i}`}
              name="shiftTime"
              type="time"
              label={`Cambio ${i + 1}`}
              defaultValue={time}
              aria-describedby="concierge-shift-times-hint"
            />
          ))}
        </div>
      </fieldset>
      <FormMessage state={state} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        {pending ? "Guardando…" : "Guardar configuración"}
      </button>
    </form>
  );
}
