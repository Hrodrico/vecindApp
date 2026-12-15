"use client";

import { useRef, useState } from "react";
import { Calendar } from "@/components/ui/Calendar";
import { CalendarIcon } from "@/components/ui/icons";
import { usePendingNavigate } from "@/components/ui/PendingNavigation";
import { PickerPopover } from "@/components/ui/PickerPopover";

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
 * * El día del libro: al tocarlo se abre el calendario de la app para saltar a un día puntual (ej: revisar lo de hace
 * * una semana cuando la administración conversa con un vecino), sin recorrerlo de a uno con las flechas.
 */
export function LogbookDayPicker({ day, today, label, path, params, headingId }: Props) {
  const navigate = usePendingNavigate();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  function choose(value: string) {
    setOpen(false);
    if (value === day) return;
    const query = new URLSearchParams(params);
    const chosen = value > today ? today : value;
    if (chosen !== today) query.set("dia", chosen);
    const search = query.toString();
    navigate(search ? `${path}?${search}` : path);
  }

  return (
    <div ref={root} className="min-w-0">
      <h2 id={headingId} className="text-center text-lg font-semibold">
        <button
          ref={trigger}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-describedby={`${headingId}-hint`}
          data-value={day}
          onClick={() => setOpen((was) => !was)}
          className="inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-xl px-2 transition hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-primary"
        >
          <span className="truncate first-letter:uppercase">{label}</span>
          <CalendarIcon aria-hidden className="h-5 w-5 shrink-0 text-primary" />
        </button>
      </h2>
      <span id={`${headingId}-hint`} className="sr-only">
        Elegir otro día
      </span>
      <PickerPopover
        open={open}
        onClose={(byKey) => {
          setOpen(false);
          if (byKey) trigger.current?.focus();
        }}
        anchorRef={trigger}
        rootRef={root}
        label="Elegir otro día"
      >
        <Calendar value={day} onSelect={choose} max={today} today={today} autoFocus />
      </PickerPopover>
    </div>
  );
}
