"use client";

import { useActionState, useState } from "react";
import { evenShiftTimes, shiftRanges } from "@/lib/concierges";
import { isTime } from "@/lib/datetime";
import { boothText, DEFAULT_BOOTH_TERM, type BoothTerm } from "@/lib/booth-terms";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { SelectField } from "@/components/ui/FormField";
import { TimeField } from "@/components/ui/TimeField";
import { FormMessage } from "@/components/ui/FormMessage";

type Props = {
  pinLength: number;
  pinLengths: readonly number[];
  /** "08:00", "20:00": cuándo empieza cada turno. */
  shiftTimes: string[];
  /** Cuántos turnos al día se pueden elegir, ej: [1, 2, 3, 4]. */
  shiftCounts: readonly number[];
  /** Recibe `pinLength`, `shiftCount` y `firstShift`. */
  action: ResultAction;
  /** Cómo llama el condominio al personal de la caseta (los textos dicen conserje o guardia). */
  term?: BoothTerm;
};

const DEFAULT_START = "08:00";

/**
 * Largo del PIN y turnos de la caseta. Se elige cuántos turnos hay al día y a qué hora empieza el primero; el resto
 * se calcula en partes iguales (así las horas siempre cuadran) y el resumen dice de qué hora a qué hora va cada uno.
 * A la hora en que empieza un turno se cierra el anterior, así quien llega no trabaja con el nombre de quien se fue.
 */
export function ConciergeSettingsForm({
  pinLength,
  pinLengths,
  shiftTimes,
  shiftCounts,
  action,
  term = DEFAULT_BOOTH_TERM,
}: Props) {
  const [state, formAction, pending] = useActionState(action, idle);
  const [count, setCount] = useState(shiftTimes.length || 2);
  const [first, setFirst] = useState(shiftTimes[0] ?? DEFAULT_START);
  // * Todos los turnos duran lo mismo: las horas salen de la primera (igual que en el servidor).
  // * Mientras se escribe ("1", "14:") aún no hay hora: el resumen espera a que esté completa.
  const ranges = isTime(first) ? shiftRanges(evenShiftTimes(first, count)) : [];

  return (
    <form action={formAction} className="space-y-6">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">¿Cuántos turnos hay al día?</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {shiftCounts.map((option) => (
            <label
              key={option}
              className="flex min-h-14 cursor-pointer flex-col justify-center rounded-2xl border border-border px-4 py-2 transition hover:border-accent has-checked:border-primary has-checked:bg-primary/12"
            >
              <span className="flex items-center gap-2 font-semibold">
                <input
                  type="radio"
                  name="shiftCount"
                  value={option}
                  checked={option === count}
                  onChange={() => setCount(option)}
                  className="h-4 w-4 accent-primary"
                />
                {option === 1 ? "1 turno" : `${option} turnos`}
              </span>
              <span className="pl-6 text-sm text-muted">de {24 / option} horas</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <TimeField
          id="concierge-first-shift"
          name="firstShift"
          label={count === 1 ? "¿A qué hora cambia el turno?" : "¿A qué hora empieza el primer turno?"}
          value={first}
          required
          className="max-w-xs"
          onValueChange={setFirst}
        />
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
          Todos los turnos duran lo mismo. A la hora en que empieza un turno se cierra el anterior, y quien llega se
          identifica con su PIN.
        </p>
      </div>

      <SelectField
        id="concierge-pin-length"
        name="pinLength"
        label="Largo del PIN"
        hint={boothText("Al cambiarlo se borran los PIN: cada conserje crea uno nuevo en su próximo turno.", term)}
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
