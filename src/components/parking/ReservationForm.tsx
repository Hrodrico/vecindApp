"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { dayLabel, formatDuration, localDate, zonedToUtc } from "@/lib/datetime";
import { availableSpots, bookingDays, durationOptions, startTimeOptions } from "@/lib/parking";
import type { ParkingReservation } from "@/types/content";
import type { ParkingRules } from "@/types/content";
import type { ParkingSpot } from "@/types/site";
import { FormMessage } from "@/components/ui/FormMessage";
import { FieldError } from "@/components/ui/FormField";
import { useRequiredField } from "@/components/ui/useRequiredField";
import type { ActionResult } from "@/components/ui/action-result";
import { Select } from "@/components/ui/Select";
import { SpotPicker } from "./SpotPicker";

/** Resultado de reservar (ver `ActionResult`); con éxito, las reservas creadas. */
export type ReservationFormState = ActionResult & { reservationIds?: string[] };

type Props = {
  spots: ParkingSpot[];
  rules: ParkingRules;
  /** Reservas vigentes de todo el condominio, para marcar los estacionamientos ya tomados. */
  reservations: Pick<ParkingReservation, "spotId" | "startsAt" | "endsAt">[];
  /** Cuántas reservas más puede hacer la vivienda: tope de los que se eligen a la vez. */
  remaining: number;
  /** Instante del render en el servidor (ISO): las opciones salen iguales en servidor y cliente. */
  now: string;
  locale: string;
  timeZone: string;
  action: (state: ReservationFormState, formData: FormData) => Promise<ReservationFormState>;
};

const DEFAULT_DURATION = 120;

/** Lleva la vista y el foco a la primera de estas reservas en la lista. Devuelve false si aún no están en pantalla. */
function showReservation(ids: string[]): boolean {
  // * La que se ve: Next conserva oculta la página anterior, y el inicio también lista las reservas.
  const item = [...document.querySelectorAll<HTMLElement>("[data-reservation]")].find(
    (element) => ids.includes(element.dataset.reservation ?? "") && (element.checkVisibility?.() ?? true),
  );
  if (!item) return false;
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  item.scrollIntoView?.({ block: "center", behavior: still ? "auto" : "smooth" });
  // * `focusVisible`: el contorno muestra cuál es la nueva, también al reservar con el dedo o el mouse.
  item.focus({ preventScroll: true, focusVisible: true } as FocusOptions);
  return true;
}

const fieldClass = "h-12 w-full rounded-xl border border-control bg-background px-3 text-base";

/** Cuántos puede elegir, bajo el título de los estacionamientos. */
function pickHint(chosen: number, remaining: number, max: number): string {
  if (remaining === 0)
    return `Tu vivienda ya tiene ${max} ${max === 1 ? "reserva vigente" : "reservas vigentes"}, el máximo permitido.`;
  if (remaining === 1)
    return chosen ? "Elegiste 1, lo que te queda disponible." : "Te queda 1 reserva: elige un estacionamiento.";
  if (chosen === 0) return `Elige uno o varios, hasta ${remaining}.`;
  return chosen === remaining ? `Elegiste ${chosen}, el máximo que te queda.` : `Elegiste ${chosen} de ${remaining}.`;
}

/**
 * Formulario de reserva: día, hora de inicio, duración y uno o varios estacionamientos (ej: tres visitas que llegan
 * juntas) en un solo envío. Solo ofrece opciones válidas según las reglas, pero el servidor vuelve a validar todo.
 * * Ninguno viene elegido: al tocar otro se sumaría, y se reservarían dos sin querer.
 */
export function ReservationForm({
  spots,
  rules,
  reservations,
  remaining,
  now: nowIso,
  locale,
  timeZone,
  action,
}: Props) {
  const now = new Date(nowIso);
  const today = localDate(now, timeZone);
  const days = bookingDays(now, rules, timeZone);
  const durations = durationOptions(rules);

  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  const terms = useRequiredField();
  const shown = useRef<string>(undefined);

  // * Reservado, la persona ve su reserva en la lista (más abajo) en vez de quedarse en el formulario lleno.
  // * También cuando llegan los datos nuevos: la reserva puede aparecer un poco después que la respuesta.
  useEffect(() => {
    const ids = (state.status === "success" && state.reservationIds) || [];
    if (ids.length && shown.current !== ids[0] && showReservation(ids)) shown.current = ids[0];
  }, [state, reservations]);
  const [date, setDate] = useState(days[0] ?? today);
  const [startChoice, setStart] = useState<string>();
  const [duration, setDuration] = useState(Math.min(DEFAULT_DURATION, durations.at(-1) ?? DEFAULT_DURATION));
  const [choice, setChoice] = useState<string[]>([]);
  const [missing, setMissing] = useState(false);
  // * Reservados, la próxima reserva parte sin ninguno elegido.
  const [last, setLast] = useState(state);
  if (state !== last) {
    setLast(state);
    if (state.status === "success") setChoice([]);
  }

  // * Valores derivados: si la hora elegida deja de ser válida, se usa la primera disponible, y un estacionamiento que
  // * se ocupa se desmarca solo.
  const starts = startTimeOptions(date, now, rules, timeZone);
  const start = startChoice && starts.includes(startChoice) ? startChoice : starts[0];
  const startsAt = start ? zonedToUtc(date, start, timeZone) : null;
  const endsAt = startsAt ? new Date(startsAt.getTime() + duration * 60_000) : null;
  const free = startsAt && endsAt ? availableSpots(spots, reservations, startsAt, endsAt) : [];
  const freeIds = new Set(free.map((spot) => spot.id));
  const chosen = choice.filter((id) => freeIds.has(id)).slice(0, remaining);
  const accessible = spots.filter((spot) => spot.accessible && chosen.includes(spot.id));

  function toggle(id: string) {
    setMissing(false);
    setChoice(chosen.includes(id) ? chosen.filter((other) => other !== id) : [...chosen, id]);
  }

  return (
    <form
      action={formAction}
      // * Con JavaScript se envía sin el reinicio automático de React 19, que dejaba marcada la
      // * opción inicial aunque ya estuviera ocupada. Sin JavaScript, `action` sigue funcionando.
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        if (!chosen.length) {
          setMissing(true);
          form.querySelector<HTMLInputElement>("input[name=spotId]:enabled")?.focus();
          return;
        }
        const formData = new FormData(form);
        startTransition(() => formAction(formData));
      }}
      className="space-y-5"
    >
      {/* * En celular, el día a lo ancho y "Desde" y "Duración" en una fila. */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <div className="col-span-2 sm:col-span-1">
          <label htmlFor="reservation-date" className="mb-1 block text-sm font-semibold">
            Día
          </label>
          <Select
            id="reservation-date"
            name="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={fieldClass}
          >
            {days.map((day) => (
              <option key={day} value={day}>
                {dayLabel(day, today, locale)}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="reservation-start" className="mb-1 block text-sm font-semibold">
            Desde
          </label>
          <Select
            id="reservation-start"
            name="start"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            className={fieldClass}
          >
            {starts.map((time) => (
              <option key={time} value={time}>
                {time}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="reservation-duration" className="mb-1 block text-sm font-semibold">
            Duración
          </label>
          <Select
            id="reservation-duration"
            name="duration"
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className={fieldClass}
          >
            {durations.map((minutes) => (
              <option key={minutes} value={minutes}>
                {formatDuration(minutes)}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <SpotPicker
        detail={`(${free.length} libres en ese horario)`}
        spots={spots}
        freeIds={freeIds}
        selected={chosen}
        onToggle={toggle}
        max={remaining}
        hint={pickHint(chosen.length, remaining, rules.maxActivePerUnit)}
        error={missing && !chosen.length ? "Elige al menos un estacionamiento." : undefined}
      />

      {accessible.length > 0 && (
        // * Con otro más, se vuelve a aceptar: el compromiso es por cada uno.
        <div key={accessible.map((spot) => spot.id).join()}>
          <label className="flex items-start gap-3 rounded-xl border border-accent bg-accent/20 p-3 text-sm">
            <input
              type="checkbox"
              name="acceptsAccessibleTerms"
              required
              aria-invalid={terms.error ? true : undefined}
              aria-describedby={terms.error ? "accessible-terms-error" : undefined}
              onInvalid={terms.onInvalid}
              onChange={terms.clear}
              className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
            />
            <span>
              {accessible.length === 1
                ? `${accessible[0].label} es para personas con discapacidad. Me comprometo a mover mi vehículo si llega alguien que lo necesite.`
                : `${new Intl.ListFormat("es", { type: "conjunction" }).format(accessible.map((spot) => spot.label))} son para personas con discapacidad. Me comprometo a mover los vehículos si llega alguien que los necesite.`}
            </span>
          </label>
          {terms.error && <FieldError id="accessible-terms-error">{terms.error}</FieldError>}
        </div>
      )}

      <FormMessage state={state} reserveSpace />

      <button
        type="submit"
        disabled={pending || !start || !free.length || !remaining}
        className="h-12 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        {pending ? "Reservando…" : chosen.length > 1 ? `Reservar ${chosen.length} estacionamientos` : "Reservar"}
      </button>
    </form>
  );
}
