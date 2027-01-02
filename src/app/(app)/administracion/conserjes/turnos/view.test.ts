import { describe, expect, it } from "vitest";
import type { ConciergeShiftRecord } from "@/types/content";
import { distributionRows, shiftDays, shiftsHref } from "./view";

const now = new Date("2026-12-02T15:00:00Z");
const shift = (over: Partial<ConciergeShiftRecord>): ConciergeShiftRecord => ({
  id: "t1",
  conciergeId: "c1",
  name: "Ana Soto",
  kind: "regular",
  startedAt: "2026-12-02T11:05:00Z",
  endsAt: "2026-12-02T23:00:00Z",
  endedAt: null,
  ...over,
});

describe("shiftsHref", () => {
  it("el mes actual no va en la URL y el filtro se conserva", () => {
    expect(shiftsHref("2026-12", "2026-12")).toBe("/administracion/conserjes/turnos");
    expect(shiftsHref("2026-11", "2026-12", "c1")).toBe("/administracion/conserjes/turnos?mes=2026-11&conserje=c1");
  });
});

describe("distributionRows", () => {
  it("la barra es la parte de las horas del mes y solo se nombra al reemplazo", () => {
    const base = { shifts: 1, day: 1, night: 0 };
    const rows = distributionRows([
      { ...base, conciergeId: "c1", name: "Ana", kind: "regular", minutes: 540 },
      { ...base, conciergeId: "c2", name: "Luis", kind: "replacement", minutes: 180 },
    ]);
    expect(rows.map(({ share, note, hours, href }) => [share, note, hours, href])).toEqual([
      [75, undefined, "9 h", undefined],
      [25, "Reemplazo", "3 h", undefined],
    ]);
  });
});

describe("shiftDays", () => {
  it("agrupa por día con la hora real, y dice quién sigue de turno", () => {
    const slot = { day: "2026-12-02", label: "08:00 a 20:00", current: false };
    const days = shiftDays(
      [
        { ...slot, startsAt: "2026-12-02T23:00:00Z", shifts: [] },
        { ...slot, startsAt: "2026-12-02T11:00:00Z", current: true, shifts: [shift({})] },
        {
          ...slot,
          startsAt: "2026-12-01T11:00:00Z",
          day: "2026-12-01",
          shifts: [
            shift({
              startedAt: "2026-12-01T11:00:00Z",
              endsAt: "2026-12-01T23:00:00Z",
              endedAt: "2026-12-01T21:30:00Z",
            }),
          ],
        },
      ],
      "2026-12-02",
      now,
    );
    expect(days.map(({ label, slots }) => [label, slots.length])).toEqual([
      ["Hoy", 2],
      [expect.stringContaining("1"), 1],
    ]);
    expect(days[0].slots[1].people[0]).toMatchObject({
      time: "Desde las 08:05, sigue de turno",
      duration: "3 h 55 min",
    });
    expect(days[1].slots[0].people[0]).toMatchObject({ time: "08:00 a 18:30", duration: "10 h 30 min" });
  });
});
