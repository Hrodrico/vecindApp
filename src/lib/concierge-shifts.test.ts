import { describe, expect, it } from "vitest";
import type { ConciergeShiftRecord } from "@/types/content";
import {
  addMonths,
  isNightShift,
  parseShiftMonth,
  shiftHistoryRange,
  shiftMinutes,
  shiftMonthRange,
  shiftSlots,
  shiftsOfMonth,
  totalsByConcierge,
} from "./concierge-shifts";

// * Chile en verano: UTC-3.
const timeZone = "America/Santiago";
const at = (local: string) => new Date(`${local}:00-03:00`);
const iso = (local: string) => at(local).toISOString();
const shiftTimes = ["08:00", "20:00"];
const now = at("2026-12-03T10:00");
const schedule = { shiftTimes, timeZone, now };

const shift = (
  name: string,
  startedAt: string,
  endsAt: string,
  endedAt: string | null = null,
): ConciergeShiftRecord => ({
  id: `${name}-${startedAt}`,
  conciergeId: name,
  name,
  kind: name === "Marta" ? "replacement" : "regular",
  startedAt: iso(startedAt),
  endsAt: iso(endsAt),
  endedAt: endedAt && iso(endedAt),
});

const day1 = shift("Ana", "2026-12-01T08:05", "2026-12-01T20:00");
const night1 = shift("Luis", "2026-12-01T20:00", "2026-12-02T08:00", "2026-12-02T02:00");
const relief = shift("Marta", "2026-12-02T02:00", "2026-12-02T08:00");
const open = shift("Ana", "2026-12-03T08:00", "2026-12-03T20:00");

describe("meses", () => {
  it("acepta un mes que existe y no es futuro; si no, el actual", () => {
    expect(parseShiftMonth("2026-11", "2026-12")).toBe("2026-11");
    for (const bad of ["2027-01", "2026-13", "ayer", undefined, ["2026-11"]])
      expect(parseShiftMonth(bad, "2026-12")).toBe("2026-12");
  });
  it("avanza y retrocede cruzando el año", () => {
    expect(addMonths("2027-01", -1)).toBe("2026-12");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
  });
  it("va de medianoche a medianoche del condominio y pide un día más por el último turno de noche", () => {
    expect(shiftMonthRange("2026-12", timeZone)).toEqual({ from: at("2026-12-01T00:00"), to: at("2027-01-01T00:00") });
    expect(shiftHistoryRange("2026-12", timeZone).to).toEqual(at("2027-01-02T00:00"));
  });
});

describe("totalsByConcierge", () => {
  it("suma turnos, día y noche y horas reales: hasta que cerró, hasta el cambio o hasta ahora", () => {
    expect(totalsByConcierge([day1, night1, relief, open], schedule)).toEqual([
      { conciergeId: "Ana", name: "Ana", kind: "regular", shifts: 2, day: 2, night: 0, minutes: 715 + 120 },
      { conciergeId: "Luis", name: "Luis", kind: "regular", shifts: 1, day: 0, night: 1, minutes: 360 },
      { conciergeId: "Marta", name: "Marta", kind: "replacement", shifts: 1, day: 0, night: 1, minutes: 360 },
    ]);
  });
  it("un turno cerrado después del cambio cuenta solo hasta el cambio", () => {
    expect(shiftMinutes(shift("Ana", "2026-12-01T08:00", "2026-12-01T20:00", "2026-12-01T21:00"), now)).toBe(720);
  });
});

describe("isNightShift", () => {
  it("mira la mitad del turno; con uno solo de 24 horas no hay noche", () => {
    expect(isNightShift(at("2026-12-01T20:30"), shiftTimes, timeZone)).toBe(true);
    expect(isNightShift(at("2026-12-01T09:00"), shiftTimes, timeZone)).toBe(false);
    expect(isNightShift(at("2026-12-01T17:00"), ["00:00", "08:00", "16:00"], timeZone)).toBe(false);
    expect(isNightShift(at("2026-12-01T03:00"), ["00:00", "08:00", "16:00"], timeZone)).toBe(true);
    expect(isNightShift(at("2026-12-01T23:00"), ["08:00"], timeZone)).toBe(false);
  });
});

describe("shiftSlots", () => {
  const all = [day1, night1, relief, open];

  it("del más reciente al más antiguo, con quienes cubrieron cada uno y los que quedaron sin identificar", () => {
    const slots = shiftSlots(all, "2026-12", day1.startedAt, schedule);
    expect(
      slots.map(({ day, label, current, shifts }) => [day, label, current, shifts.map(({ name }) => name)]),
    ).toEqual([
      ["2026-12-03", "08:00 a 20:00", true, ["Ana"]],
      ["2026-12-02", "20:00 a 08:00", false, []],
      ["2026-12-02", "08:00 a 20:00", false, []],
      ["2026-12-01", "20:00 a 08:00", false, ["Luis", "Marta"]],
      ["2026-12-01", "08:00 a 20:00", false, ["Ana"]],
    ]);
  });

  it("antes del primer registro no dice que faltó identificarse", () => {
    expect(shiftSlots([open], "2026-12", open.startedAt, schedule)).toHaveLength(1);
    expect(shiftSlots([], "2026-12", null, schedule)).toEqual([]);
    expect(shiftSlots([], "2026-11", open.startedAt, schedule)).toEqual([]);
  });

  it("quien llegó pasada la medianoche del 1 cubre el último turno del mes anterior, y cuenta en el mes en que llegó", () => {
    const late = shift("Luis", "2026-12-01T00:30", "2026-12-01T08:00");
    const first = iso("2026-10-01T08:00");
    const lastOfNovember = shiftSlots([late], "2026-11", first, schedule)[0];
    expect(lastOfNovember).toMatchObject({ day: "2026-11-30", shifts: [late] });
    expect(shiftsOfMonth([late], "2026-11", timeZone)).toEqual([]);
    expect(shiftSlots([late], "2026-12", first, schedule).at(-1)).toMatchObject({ day: "2026-11-30", shifts: [late] });
    expect(shiftsOfMonth([late], "2026-12", timeZone)).toEqual([late]);
  });

  it("con otros horarios, un turno que alguien ya cubría no queda sin identificar", () => {
    const slots = shiftSlots([day1], "2026-12", day1.startedAt, {
      shiftTimes: ["08:00", "14:00", "20:00", "02:00"],
      timeZone,
      now: at("2026-12-01T21:00"),
    });
    expect(slots.map(({ label, shifts }) => [label, shifts.length])).toEqual([
      ["20:00 a 02:00", 0],
      ["08:00 a 14:00", 1],
    ]);
  });
});
