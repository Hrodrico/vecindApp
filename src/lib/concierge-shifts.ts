import { nextShiftChange } from "@/lib/concierges";
import { addDays, localDate, localTime, zonedToUtc } from "@/lib/datetime";
import { shiftStartAt } from "@/lib/logbook";
import type { Permission } from "@/lib/roles";
import type { ConciergeKind, ConciergeShiftRecord } from "@/types/content";

/**
 * * Turnos de la caseta, mes a mes: cómo se repartieron y quién cubrió cada uno. Es lo que pasó, no una
 * * planificación: la app no sabe quién tenía que venir. Un turno "sin identificar" tampoco dice que la caseta
 * * estuviera vacía, solo que nadie puso su PIN o su huella.
 */

/** Solo la administración y el super administrador (el aviso de privacidad lo promete): la base repite la regla. */
export const CONCIERGE_SHIFTS_PERMISSION: Permission = "residents:manage";

const DAY_MS = 864e5;

/** ?mes=AAAA-MM: un mes que existe y no es futuro; si no, el actual. */
export function parseShiftMonth(value: unknown, current: string): string {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && value <= current ? value : current;
}

/** "2027-01" y -1 → "2026-12". */
export function addMonths(month: string, count: number): string {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + count, 1)).toISOString().slice(0, 7);
}

/** Del primer instante del mes al primero del siguiente, en la zona del condominio. */
export function shiftMonthRange(month: string, timeZone: string): { from: Date; to: Date } {
  const start = (value: string) => zonedToUtc(`${value}-01`, "00:00", timeZone) ?? new Date(`${value}-01T00:00:00Z`);
  return { from: start(month), to: start(addMonths(month, 1)) };
}

/** Lo que se pide a la base: el mes y un día más, porque en el último turno alguien pudo llegar pasada la medianoche. */
export function shiftHistoryRange(month: string, timeZone: string): { from: Date; to: Date } {
  const { from, to } = shiftMonthRange(month, timeZone);
  return { from, to: new Date(to.getTime() + DAY_MS) };
}

/** Un turno cuenta en el mes en que empezó, como en Indicadores (el de noche del 31 queda en ese mes). */
export function shiftsOfMonth(shifts: ConciergeShiftRecord[], month: string, timeZone: string): ConciergeShiftRecord[] {
  return shifts.filter((shift) => localDate(new Date(shift.startedAt), timeZone).startsWith(month));
}

/** Hasta cuándo trabajó: hasta que lo cerró, hasta el cambio de turno o, si sigue abierto, hasta ahora. */
export function shiftEnd({ endsAt, endedAt }: ConciergeShiftRecord, now: Date): Date {
  return new Date(Math.min(endedAt ? Date.parse(endedAt) : Infinity, Date.parse(endsAt), now.getTime()));
}

export const isOpenShift = ({ endsAt, endedAt }: ConciergeShiftRecord, now: Date) => !endedAt && new Date(endsAt) > now;

const exactMinutes = (shift: ConciergeShiftRecord, now: Date) =>
  Math.max(0, (shiftEnd(shift, now).getTime() - Date.parse(shift.startedAt)) / 60_000);

export const shiftMinutes = (shift: ConciergeShiftRecord, now: Date) => Math.round(exactMinutes(shift, now));

/**
 * De noche: si la mitad del turno cae entre las 21:00 y las 07:00 (con turnos de 08:00 a 20:00, el otro). Con un solo
 * turno de 24 horas no hay día ni noche.
 */
export function isNightShift(at: Date, shiftTimes: string[], timeZone: string): boolean {
  if (shiftTimes.length < 2) return false;
  const start = shiftStartAt(at, shiftTimes, timeZone).getTime();
  const end = nextShiftChange(at, shiftTimes, timeZone).getTime();
  const middle = localTime(new Date((start + end) / 2), timeZone);
  return middle >= "21:00" || middle < "07:00";
}

type Schedule = { shiftTimes: string[]; timeZone: string; now: Date };

export type ShiftTotal = {
  conciergeId: string;
  name: string;
  kind: ConciergeKind;
  shifts: number;
  day: number;
  night: number;
  minutes: number;
};

/** Cuánto trabajó cada conserje, de más a menos horas. */
export function totalsByConcierge(
  shifts: ConciergeShiftRecord[],
  { shiftTimes, timeZone, now }: Schedule,
): ShiftTotal[] {
  const totals = new Map<string, ShiftTotal>();
  for (const shift of shifts) {
    const { conciergeId, name, kind } = shift;
    const total = totals.get(conciergeId) ?? { conciergeId, name, kind, shifts: 0, day: 0, night: 0, minutes: 0 };
    total.shifts += 1;
    total[isNightShift(new Date(shift.startedAt), shiftTimes, timeZone) ? "night" : "day"] += 1;
    total.minutes += exactMinutes(shift, now);
    totals.set(conciergeId, total);
  }
  return [...totals.values()]
    .map((total) => ({ ...total, minutes: Math.round(total.minutes) }))
    .toSorted((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name, "es"));
}

export type ShiftSlot = {
  /** ISO UTC. */
  startsAt: string;
  /** Día en que empieza, "AAAA-MM-DD". */
  day: string;
  /** "08:00 a 20:00". */
  label: string;
  /** Es el turno en curso. */
  current: boolean;
  /** Quienes lo cubrieron, en orden de llegada; vacío, nadie se identificó. */
  shifts: ConciergeShiftRecord[];
};

/**
 * Los turnos del mes según los horarios del condominio, del más reciente al más antiguo, con quiénes cubrieron cada
 * uno. Antes de `firstShiftAt` no hay registro: esos no aparecen, en vez de decir que nadie se identificó.
 * ! `shiftTimes` son los horarios de hoy. Si cambiaron, un turno antiguo puede cruzarse con dos de los actuales: el que
 * ! alguien ya cubría no se marca sin identificar.
 */
export function shiftSlots(
  shifts: ConciergeShiftRecord[],
  month: string,
  firstShiftAt: string | null,
  { shiftTimes, timeZone, now }: Schedule,
): ShiftSlot[] {
  if (!firstShiftAt) return [];
  const { from, to } = shiftMonthRange(month, timeZone);
  const starts = new Set<number>();
  for (let day = `${month}-01`; day.startsWith(month); day = addDays(day, 1))
    for (const time of shiftTimes) {
      const start = zonedToUtc(day, time, timeZone);
      if (start) starts.add(start.getTime());
    }
  // * El turno de la noche anterior, si alguien llegó a él ya en este mes (ej: un relevo a las 02:00 del día 1).
  starts.add(shiftStartAt(from, shiftTimes, timeZone).getTime());

  return [...starts]
    .filter((start) => start <= now.getTime() && start < to.getTime())
    .toSorted((a, b) => b - a)
    .flatMap((start) => {
      const startsAt = new Date(start);
      const end = nextShiftChange(startsAt, shiftTimes, timeZone);
      const own = shifts.filter(
        ({ startedAt }) => Date.parse(startedAt) >= start && Date.parse(startedAt) < end.getTime(),
      );
      if (own.length === 0) {
        const covered = shifts.some(
          (shift) => Date.parse(shift.startedAt) < end.getTime() && shiftEnd(shift, now).getTime() > start,
        );
        if (covered || start < from.getTime() || end <= new Date(firstShiftAt)) return [];
      }
      return [
        {
          startsAt: startsAt.toISOString(),
          day: localDate(startsAt, timeZone),
          label: `${localTime(startsAt, timeZone)} a ${localTime(end, timeZone)}`,
          current: end > now,
          shifts: own.toSorted((a, b) => a.startedAt.localeCompare(b.startedAt)),
        },
      ];
    });
}
