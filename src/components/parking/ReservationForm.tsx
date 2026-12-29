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

/** Resultado de reservar (ver `ActionResult`); con éxito, la reserva creada. */
export type ReservationFormState = ActionResult & { reservationId?: string };

type Props = {
  spots: ParkingSpot[];
  rules: ParkingRules;
  /** Reservas vigentes de todo el condominio, para marcar los estacionamientos ya tomados. */
  reservations: Pick<ParkingReservation, "spotId" | "startsAt" | "endsAt">[];
  /** Instante del render en el servidor (ISO): las opciones salen iguales en servidor y cliente. */
  now: string;
  locale: string;
  timeZone: string;
  action: (state: ReservationFormState, formData: FormData) => Promise<ReservationFormState>;
};

const DEFAULT_DURATION = 120;

/** Lleva la vista y el foco a una reserva de la lista. Devuelve false si todavía no está en pantalla. */
function showReservation(id: string): boolean {
  // * La que se ve: Next conserva oculta la página anterior, y el inicio también lista las reservas.
  const item = [...document.querySelectorAll<HTMLElement>("[data-reservation]")].find(
    (element) => element.dataset.reservation === id && (element.checkVisibility?.() ?? true),
  );
  if (!item) return false;
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  item.scrollIntoView?.({ block: "center", behavior: still ? "auto" : "smooth" });
  // * `focusVisible`: el contorno muestra cuál es la nueva, también al reservar con el dedo o el mouse.
  item.focus({ preventScroll: true, focusVisible: true } as FocusOptions);
  return true;
}

const fieldClass = "h-12 w-full rounded-xl border border-border bg-background px-3 text-base";

/**
 * Formulario de reserva: día, hora de inicio, duración y estacionamiento. Solo ofrece opciones
 * válidas según las reglas, pero el servidor vuelve a validar todo al enviar.
 */
export function ReservationForm({ spots, rules, reservations, now: nowIso, locale, timeZone, action }: Props) {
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
    const id = state.status === "success" ? state.reservationId : undefined;
    if (id && shown.current !== id && showReservation(id)) shown.current = id;
  }, [state, reservations]);
  const [date, setDate] = useState(days[0] ?? today);
  const [startChoice, setStart] = useState<string>();
  const [duration, setDuration] = useState(Math.min(DEFAULT_DURATION, durations.at(-1) ?? DEFAULT_DURATION));
  const [spotChoice, setSpot] = useState<string>();

  // * Valores derivados: si la opción elegida deja de ser válida, se usa la primera disponible.
  const starts = startTimeOptions(date, now, rules, timeZone);
  const start = startChoice && starts.includes(startChoice) ? startChoice : starts[0];
  const startsAt = start ? zonedToUtc(date, start, timeZone) : null;
  const endsAt = startsAt ? new Date(startsAt.getTime() + duration * 60_000) : null;
  const free = startsAt && endsAt ? availableSpots(spots, reservations, startsAt, endsAt) : [];
  const freeIds = new Set(free.map((spot) => spot.id));
  // * Primero se sugieren los no accesibles, para dejar libres los de personas con discapacidad.
  const suggested = free.find((spot) => !spot.accessible) ?? free[0];
  const spotId = spotChoice && freeIds.has(spotChoice) ? spotChoice : suggested?.id;
  const selectedSpot = spots.find((spot) => spot.id === spotId);

  return (
    <form
      action={formAction}
      // * Con JavaScript se envía sin el reinicio automático de React 19, que dejaba marcada la
      // * opción inicial aunque ya estuviera ocupada. Sin JavaScript, `action` sigue funcionando.
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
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
        value={spotId}
        onChange={setSpot}
      />

      {selectedSpot?.accessible && (
        <div>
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
              {selectedSpot.label} es para personas con discapacidad. Me comprometo a mover mi vehículo si llega alguien
              que lo necesite.
            </span>
          </label>
          {terms.error && <FieldError id="accessible-terms-error">{terms.error}</FieldError>}
        </div>
      )}

      <FormMessage state={state} reserveSpace />

      <button
        type="submit"
        disabled={pending || !spotId || !start}
        className="h-12 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        {pending ? "Reservando…" : "Reservar"}
      </button>
    </form>
  );
}
