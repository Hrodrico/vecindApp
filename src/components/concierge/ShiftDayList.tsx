import { badgeTone } from "@/components/ui/badge-styles";

export type ShiftDayItem = {
  /** "2026-12-31". */
  day: string;
  /** "jue 31 dic". */
  label: string;
  slots: {
    id: string;
    /** "08:00 a 20:00". */
    label: string;
    current: boolean;
    /** Vacío: nadie se identificó. */
    people: {
      id: string;
      name: string;
      note?: string;
      /** "08:05 a 20:00" o "Desde las 08:05, sigue de turno". */
      time: string;
      /** "11 h 55 min". */
      duration: string;
    }[];
  }[];
};

/** Quién cubrió cada turno, día por día, con su hora real de ingreso y de término. */
export function ShiftDayList({ days, label }: { days: ShiftDayItem[]; label: string }) {
  return (
    <ul aria-label={label} className="space-y-3">
      {days.map(({ day, label: dayLabel, slots }) => (
        <li key={day} className="rounded-2xl border border-border bg-background p-4">
          <h3 className="font-semibold first-letter:uppercase">{dayLabel}</h3>
          <ul className="mt-2 divide-y divide-border">
            {slots.map((slot) => (
              <li key={slot.id} className="grid gap-1 py-2 text-sm first:pt-0 last:pb-0 sm:grid-cols-[9rem_1fr]">
                <p className="text-muted">
                  {slot.label}
                  {slot.current && <span className="block">En curso</span>}
                </p>
                {slot.people.length > 0 ? (
                  <ul className="space-y-1">
                    {slot.people.map((person) => (
                      <li key={person.id} className="flex flex-wrap justify-between gap-x-3">
                        <span>
                          <span className="font-semibold">{person.name}</span>
                          {person.note && <span className="text-muted"> · {person.note}</span>}
                        </span>
                        <span className="text-muted tabular-nums">
                          {person.time} · {person.duration}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badgeTone.warning}`}>
                      Sin identificar
                    </span>
                  </p>
                )}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
