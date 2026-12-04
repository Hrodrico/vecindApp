"use client";

import { useActionState } from "react";
import type { FormState } from "./types";
import { FormMessage } from "@/components/ui/FormMessage";
import { ClearableInput } from "@/components/ui/ClearableInput";

type Props = {
  /** Fecha mínima (hoy, en la zona del condominio), "AAAA-MM-DD". */
  minDate: string;
  /** Recibe title, date, time, location, linkUrl y note. */
  action: (state: FormState, formData: FormData) => Promise<FormState>;
};

const fieldClass = "h-12 w-full rounded-xl border border-border bg-background px-3 text-base";
const labelClass = "mb-1 block text-sm font-semibold";
const optional = <span className="font-normal text-muted">(opcional)</span>;

/** Aviso del próximo evento para el inicio: solo informativo, la inscripción va por el enlace. */
export function UpcomingEventForm({ minDate, action }: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label htmlFor="event-title" className={labelClass}>
          Evento
        </label>
        <ClearableInput
          id="event-title"
          clearLabel="Borrar el nombre del evento"
          name="title"
          required
          maxLength={120}
          placeholder="Ej: Navidad en la plaza"
          className={fieldClass}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="event-date" className={labelClass}>
            Fecha
          </label>
          <input id="event-date" name="date" type="date" required min={minDate} className={fieldClass} />
        </div>
        <div>
          <label htmlFor="event-time" className={labelClass}>
            Hora {optional}
          </label>
          <input id="event-time" name="time" type="time" className={fieldClass} />
        </div>
      </div>
      <div>
        <label htmlFor="event-location" className={labelClass}>
          Lugar {optional}
        </label>
        <ClearableInput
          id="event-location"
          name="location"
          maxLength={120}
          clearLabel="Borrar el lugar"
          className={fieldClass}
        />
      </div>
      <div>
        <label htmlFor="event-link" className={labelClass}>
          Enlace al formulario o grupo {optional}
        </label>
        <ClearableInput
          id="event-link"
          clearLabel="Borrar el enlace"
          name="linkUrl"
          type="url"
          maxLength={500}
          placeholder="https://"
          className={fieldClass}
        />
      </div>
      <div>
        <label htmlFor="event-note" className={labelClass}>
          Nota {optional}
        </label>
        <textarea
          id="event-note"
          name="note"
          rows={2}
          maxLength={500}
          className="w-full rounded-xl border border-border bg-background p-3 text-base"
        />
      </div>
      <FormMessage state={state} reserveSpace />
      <button
        type="submit"
        disabled={pending}
        className="h-12 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-50 motion-reduce:active:scale-100 sm:w-auto"
      >
        Anunciar en el inicio
      </button>
    </form>
  );
}
