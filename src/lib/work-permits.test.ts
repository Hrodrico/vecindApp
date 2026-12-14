import { describe, expect, it } from "vitest";
import { REQUIRED_MESSAGE } from "@/lib/form-schemas";
import type { WorkPermit } from "@/types/content";
import type { ParkingSpot } from "@/types/site";
import {
  parseWorkPermit,
  permitDaysLabel,
  permitExtensionDays,
  permitLastDay,
  permitLimit,
  permitMessages,
  permitPauseEnd,
  permitRanges,
  permitStartDays,
  type WorkPermitFields,
} from "./work-permits";

const timeZone = "America/Santiago";
const now = new Date("2026-12-01T15:00:00Z"); // 12:00 en Santiago
const today = "2026-12-01";
const spots: ParkingSpot[] = [
  { id: "1", label: "Estacionamiento 1" },
  { id: "2", label: "Estacionamiento 2" },
];
const permit = (extra: Partial<WorkPermit> = {}): WorkPermit => ({
  id: "p",
  unitId: "casa-1",
  spotId: "1",
  plate: "BBCC12",
  description: "Cambio de piso",
  startsOn: "2026-12-01",
  endsOn: "2026-12-14",
  schedule: "daytime",
  ...extra,
});

describe("permitRanges", () => {
  it("de día, un horario por día de 8:00 a 20:00; el de hoy, desde ahora", () => {
    const ranges = permitRanges({ startsOn: today, endsOn: "2026-12-03", schedule: "daytime" }, now, timeZone);
    expect(ranges.map(({ startsAt, endsAt }) => [startsAt.toISOString(), endsAt.toISOString()])).toEqual([
      ["2026-12-01T15:00:00.000Z", "2026-12-01T23:00:00.000Z"],
      ["2026-12-02T11:00:00.000Z", "2026-12-02T23:00:00.000Z"],
      ["2026-12-03T11:00:00.000Z", "2026-12-03T23:00:00.000Z"],
    ]);
  });

  it("día y noche, uno solo hasta la medianoche del último día", () => {
    const ranges = permitRanges({ startsOn: "2026-12-02", endsOn: "2026-12-03", schedule: "all-day" }, now, timeZone);
    expect(ranges.map(({ startsAt, endsAt }) => [startsAt.toISOString(), endsAt.toISOString()])).toEqual([
      ["2026-12-02T03:00:00.000Z", "2026-12-04T03:00:00.000Z"],
    ]);
  });

  it("no queda horario si hoy ya pasaron las 20:00", () => {
    const night = new Date("2026-12-02T00:00:00Z"); // 21:00 del 1
    expect(permitRanges({ startsOn: today, endsOn: today, schedule: "daytime" }, night, timeZone)).toEqual([]);
  });
});

describe("pausa de 30 días", () => {
  it("corre desde el último día en que rigió; si no alcanzó a empezar, no hay", () => {
    expect(permitLastDay(permit(), timeZone)).toBe("2026-12-14");
    expect(permitLastDay(permit({ closedAt: "2026-12-05T15:00:00Z" }), timeZone)).toBe("2026-12-05");
    expect(permitLastDay(permit({ closedAt: "2026-11-30T15:00:00Z" }), timeZone)).toBeNull();
    expect(permitPauseEnd([permit({ startsOn: "2026-10-20", endsOn: "2026-11-05" })], timeZone)).toBe("2026-12-06");
    expect(permitPauseEnd([], timeZone)).toBeNull();
  });

  it("deja registrar con anticipación uno que parte después de la pausa", () => {
    expect(permitStartDays(today)).toHaveLength(15);
    expect(permitStartDays(today, "2026-12-06")[0]).toBe("2026-12-06");
    expect(permitStartDays(today, "2026-12-20")).toEqual([]);
  });
});

describe("permitLimit", () => {
  const input = { unitId: "casa-3", startsOn: "2026-12-10", endsOn: "2026-12-20" };
  const resident = { today, timeZone, isAdministration: false };
  const others = [permit(), permit({ id: "q", unitId: "casa-2", startsOn: "2026-12-14", endsOn: "2026-12-16" })];

  it("acepta hasta 2 a la vez, contando día por día", () => {
    expect(permitLimit(input, others, resident)).toBe(permitMessages.full);
    expect(permitLimit({ ...input, startsOn: "2026-12-15" }, others, resident)).toBeNull();
    expect(permitLimit(input, [{ ...others[0], closedAt: now.toISOString() }, others[1]], resident)).toBeNull();
  });

  it("la administración pasa el máximo y la pausa, pero no da dos a la misma casa", () => {
    const admin = { ...resident, isAdministration: true };
    const past = permit({ unitId: "casa-3", startsOn: "2026-11-10", endsOn: "2026-11-20" });
    expect(permitLimit(input, [...others, past], admin)).toBeNull();
    expect(permitLimit(input, [past], resident)).toBe(permitMessages.pause);
    expect(permitLimit({ ...input, unitId: "casa-1" }, others, admin)).toBe(permitMessages.active);
  });
});

describe("parseWorkPermit", () => {
  const context = { startDays: permitStartDays(today), spots, busy: [], now, timeZone, needsAuthorization: true };
  const fields: WorkPermitFields = {
    unitId: "casa-1",
    description: " Cambio de piso ",
    startsOn: "2026-12-02",
    endsOn: "2026-12-15",
    schedule: "all-day",
    plate: "bbcc-12",
    foreignPlate: "",
    spotId: "1",
    authorized: "on",
  };

  it("la vivienda declara que su obra está autorizada; a la administración no se le pide", () => {
    const undeclared = { ...fields, authorized: "" };
    expect(parseWorkPermit(undeclared, context)).toEqual({
      ok: false,
      fieldErrors: { authorized: permitMessages.unauthorized },
    });
    expect(parseWorkPermit(undeclared, { ...context, needsAuthorization: false }).ok).toBe(true);
  });

  it("normaliza lo escrito", () => {
    expect(parseWorkPermit(fields, context)).toEqual({
      ok: true,
      input: {
        unitId: "casa-1",
        spotId: "1",
        plate: "BBCC12",
        description: "Cambio de piso",
        startsOn: "2026-12-02",
        endsOn: "2026-12-15",
        schedule: "all-day",
      },
    });
  });

  it("marca lo que falta y los días fuera de plazo", () => {
    const empty = parseWorkPermit({ ...fields, description: "", plate: "", spotId: "" }, context);
    expect(empty).toMatchObject({
      ok: false,
      fieldErrors: { description: REQUIRED_MESSAGE, plate: REQUIRED_MESSAGE, spotId: expect.any(String) },
    });
    expect(parseWorkPermit({ ...fields, endsOn: "2026-12-16" }, context)).toMatchObject({
      ok: false,
      fieldErrors: { endsOn: expect.stringContaining("2 semanas") },
    });
    expect(parseWorkPermit({ ...fields, startsOn: "2026-12-16" }, context)).toMatchObject({
      ok: false,
      fieldErrors: { startsOn: expect.any(String) },
    });
  });

  it("exige que esté libre todos los días; de día no le estorba una reserva de noche", () => {
    const busy = [{ spotId: "1", startsAt: "2026-12-04T23:00:00Z", endsAt: "2026-12-05T02:00:00Z" }];
    expect(parseWorkPermit(fields, { ...context, busy })).toMatchObject({
      ok: false,
      fieldErrors: { spotId: permitMessages.taken },
    });
    expect(parseWorkPermit({ ...fields, schedule: "daytime" }, { ...context, busy }).ok).toBe(true);
  });
});

it("los días para extenderlo parten después del término", () => {
  const days = permitExtensionDays(permit());
  expect([days[0], days.at(-1)]).toEqual(["2026-12-15", "2026-12-28"]);
  expect(permitDaysLabel({ startsOn: today, endsOn: today }, today, "es-CL")).toBe("Hoy");
});
