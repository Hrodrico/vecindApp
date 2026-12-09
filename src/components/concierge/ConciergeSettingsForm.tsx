"use client";

import { useActionState, useState } from "react";
import { evenShiftTimes, shiftRanges } from "@/lib/concierges";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { SelectField, TextField } from "@/components/ui/FormField";
import { FormMessage } from "@/components/ui/FormMessage";

type Props = {
  pinLength: number;
  pinLengths: readonly number[];
  /** "08:00", "20:00": cuándo empieza cada turno. */
  shiftTimes: string[];
  /** Cuántos turnos al día se pueden elegir, ej: [1, 2, 3, 4]. */
  shiftCounts: readonly number[];
  /** Recibe `pinLength` y un `shiftTime` por turno. */
  action: ResultAction;
};

const DEFAULT_START = "08:00";

/**
 * Largo del PIN y turnos de la caseta. Primero se elige cuántos turnos hay al día y la app propone sus horas
 * repartidas en partes iguales (se pueden ajustar); el resumen dice de qué hora a qué hora va cada uno. A la hora
 * en que empieza un turno se cierra el anterior, así quien llega no trabaja con el nombre de quien se fue.
 */
export function ConciergeSettingsForm({ pinLength, pinLengths, shiftTimes, shiftCounts, action }: Props) {
  const [state, formAction, pending] = useActionState(action, idle);
  const [times, setTimes] = useState(shiftTimes.length ? shiftTimes : evenShiftTimes(DEFAULT_START, 2));

  const chooseCount = (count: number) => setTimes(evenShiftTimes(times[0] || DEFAULT_START, count));
  const changeTime = (index: number, value: string) =>
    setTimes((current) => current.map((time, i) => (i === index ? value : time)));
  const ranges = shiftRanges(times.filter(Boolean));

  return (
    <form action={formAction} className="space-y-6">
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">¿Cuántos turnos hay al día?</legend>
        <p className="mb-2 text-sm text-muted">
          Al elegir, las horas se reparten en partes iguales; luego puedes ajustarlas.
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {shiftCounts.map((count) => (
            <label
              key={count}
              className="flex min-h-14 cursor-pointer flex-col justify-center rounded-2xl border border-border px-4 py-2 transition hover:border-accent has-checked:border-primary has-checked:bg-primary/12"
            >
              <span className="flex items-center gap-2 font-semibold">
                <input
                  type="radio"
                  name="shiftCount"
                  value={count}
                  checked={times.length === count}
                  onChange={() => chooseCount(count)}
                  className="h-4 w-4 accent-primary"
                />
                {count === 1 ? "1 turno" : `${count} turnos`}
              </span>
              <span className="pl-6 text-sm text-muted">de {24 / count} horas</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">¿A qué hora empieza cada turno?</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {times.map((time, i) => (
            <TextField
              key={`${times.length}-${i}`}
              id={`concierge-shift-time-${i}`}
              name="shiftTime"
              type="time"
              label={times.length === 1 ? "Empieza" : `Turno ${i + 1}`}
              value={time}
              required
              onChange={(e) => changeTime(i, e.target.value)}
            />
          ))}
        </div>
        {/* * El resumen en 24 horas: el campo de hora sigue el formato del navegador (a veces a.m./p.m.). */}
        <ul aria-label="Resumen de los turnos" aria-live="polite" className="mt-3 space-y-1 text-sm text-muted">
          {ranges.map((range, i) => (
            <li key={i}>
              {ranges.length === 1
                ? `Un turno de 24 horas: cambia a las ${range.start}.`
                : `Turno ${i + 1}: de ${range.start} a ${range.end}.`}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-muted">
          A la hora en que empieza un turno se cierra el anterior, y quien llega se identifica con su PIN.
        </p>
      </fieldset>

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
