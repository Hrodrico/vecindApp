"use client";

import { CalendarIcon } from "@/components/ui/icons";
import { usePendingNavigate } from "@/components/ui/PendingNavigation";

type Props = {
  /** "AAAA-MM-DD" del día que se lee y de hoy (el último que se puede elegir). */
  day: string;
  today: string;
  /** "Hoy, lunes, 14 de diciembre". */
  label: string;
  /** Página del libro y los filtros que se conservan al cambiar de día (ej: { tipo: "reclamos" }). */
  path: string;
  params: Record<string, string>;
  headingId: string;
};

/**
 * * El día del libro: al tocarlo se abre el calendario del dispositivo para saltar a un día puntual (ej: revisar lo
 * * de hace una semana cuando la administración conversa con un vecino), sin recorrerlo de a uno con las flechas.
 */
export function LogbookDayPicker({ day, today, label, path, params, headingId }: Props) {
  const navigate = usePendingNavigate();

  function choose(value: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
    const query = new URLSearchParams(params);
    const chosen = value > today ? today : value;
    if (chosen !== today) query.set("dia", chosen);
    const search = query.toString();
    navigate(search ? `${path}?${search}` : path);
  }

  return (
    <div className="relative min-w-0 rounded-xl transition hover:bg-accent/15 has-focus-visible:outline-2 has-focus-visible:outline-primary">
      <h2
        id={headingId}
        className="flex min-h-11 items-center justify-center gap-2 px-2 text-center text-lg font-semibold first-letter:uppercase"
      >
        <span>{label}</span>
        <CalendarIcon aria-hidden className="h-5 w-5 shrink-0 text-primary" />
      </h2>
      {/* * Transparente sobre el título: en el celular, tocarlo abre el calendario; en el computador, showPicker(). */}
      <input
        type="date"
        aria-label="Elegir otro día"
        value={day}
        max={today}
        onClick={(event) => {
          try {
            event.currentTarget.showPicker();
          } catch {
            // * Navegadores sin showPicker(): el campo ya tiene el foco y se escribe la fecha.
          }
        }}
        onChange={(event) => choose(event.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  );
}
