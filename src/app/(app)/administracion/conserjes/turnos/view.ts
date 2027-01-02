import { conciergeKindLabels } from "@/lib/concierges";
import { isOpenShift, shiftEnd, shiftMinutes, type ShiftSlot, type ShiftTotal } from "@/lib/concierge-shifts";
import { dayLabel, formatDuration, localTime } from "@/lib/datetime";
import { CONCIERGE_SHIFTS_HREF } from "@/lib/navigation";
import { site } from "@/lib/site";
import type { ConciergeKind, ConciergeShiftRecord } from "@/types/content";
import type { ShiftDayItem } from "@/components/concierge/ShiftDayList";
import type { ShiftDistributionRow } from "@/components/concierge/ShiftDistribution";

/** Los turnos de un mes, de todos o de un conserje. El mes actual no va en la URL. */
export function shiftsHref(month: string, current: string, conciergeId?: string): string {
  const query = new URLSearchParams();
  if (month !== current) query.set("mes", month);
  if (conciergeId) query.set("conserje", conciergeId);
  const search = query.toString();
  return search ? `${CONCIERGE_SHIFTS_HREF}?${search}` : CONCIERGE_SHIFTS_HREF;
}

// * Lo normal es ser titular: solo se nombra al reemplazo.
const kindNote = (kind: ConciergeKind) => (kind === "replacement" ? conciergeKindLabels.replacement : undefined);

/** `hrefOf`: los turnos solo de esa persona; sin él, los nombres no son enlaces. */
export function distributionRows(totals: ShiftTotal[], hrefOf?: (id: string) => string): ShiftDistributionRow[] {
  const minutes = totals.reduce((sum, total) => sum + total.minutes, 0);
  return totals.map((total) => ({
    id: total.conciergeId,
    name: total.name,
    note: kindNote(total.kind),
    shifts: total.shifts,
    day: total.day,
    night: total.night,
    // * Las horas exactas de cada turno van en el día por día.
    hours: formatDuration(total.minutes < 60 ? total.minutes : Math.round(total.minutes / 60) * 60),
    share: minutes ? (total.minutes / minutes) * 100 : 0,
    href: hrefOf?.(total.conciergeId),
  }));
}

function timeLabel(shift: ConciergeShiftRecord, now: Date): string {
  const start = localTime(new Date(shift.startedAt), site.timeZone);
  return isOpenShift(shift, now)
    ? `Desde las ${start}, sigue de turno`
    : `${start} a ${localTime(shiftEnd(shift, now), site.timeZone)}`;
}

/** Los turnos agrupados por el día en que empiezan, en el orden en que vienen. */
export function shiftDays(slots: ShiftSlot[], today: string, now: Date): ShiftDayItem[] {
  const days = new Map<string, ShiftDayItem>();
  for (const slot of slots) {
    const item = days.get(slot.day) ?? { day: slot.day, label: dayLabel(slot.day, today, site.locale), slots: [] };
    item.slots.push({
      id: slot.startsAt,
      label: slot.label,
      current: slot.current,
      people: slot.shifts.map((shift) => ({
        id: shift.id,
        name: shift.name,
        note: kindNote(shift.kind),
        time: timeLabel(shift, now),
        duration: formatDuration(shiftMinutes(shift, now)),
      })),
    });
    days.set(slot.day, item);
  }
  return [...days.values()];
}
