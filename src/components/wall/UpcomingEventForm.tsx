"use client";

import { useActionState } from "react";
import type { FormState } from "./types";
import { FormMessage } from "@/components/ui/FormMessage";
import { DateField } from "@/components/ui/DateField";
import { TextareaField, TextField } from "@/components/ui/FormField";
import { TimeField } from "@/components/ui/TimeField";
import { useSavedCount } from "@/components/ui/useSavedCount";

type Props = {
  /** Fecha mínima (hoy, en la zona del condominio), "AAAA-MM-DD". */
  minDate: string;
  /** Recibe title, date, time, location, linkUrl y note. */
  action: (state: FormState, formData: FormData) => Promise<FormState>;
};

const optional = <span className="font-normal text-muted">(opcional)</span>;

/** Aviso del próximo evento para el inicio: solo informativo, la inscripción va por el enlace. */
export function UpcomingEventForm({ minDate, action }: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  const saved = useSavedCount(state);

  return (
    <form action={formAction} className="space-y-4">
      <div key={saved} className="space-y-4">
        <TextField
          id="event-title"
          label="Evento"
          clearLabel="Borrar el nombre del evento"
          name="title"
          required
          maxLength={120}
          placeholder="Ej: Navidad en la plaza"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <DateField id="event-date" name="date" label="Fecha" required min={minDate} today={minDate} />
          <TimeField id="event-time" name="time" label={<>Hora {optional}</>} />
        </div>
        <TextField
          id="event-location"
          name="location"
          label={<>Lugar {optional}</>}
          maxLength={120}
          clearLabel="Borrar el lugar"
        />
        <TextField
          id="event-link"
          label={<>Enlace al formulario o grupo {optional}</>}
          clearLabel="Borrar el enlace"
          name="linkUrl"
          type="url"
          maxLength={500}
          placeholder="https://"
        />
        <TextareaField id="event-note" name="note" label={<>Nota {optional}</>} rows={2} maxLength={500} />
      </div>
      <FormMessage state={state} reserveSpace />
      <button
        type="submit"
        disabled={pending}
        className="h-12 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        Anunciar en el inicio
      </button>
    </form>
  );
}
