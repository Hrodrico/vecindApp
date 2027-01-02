import { describe, expect, it } from "vitest";
import type { Concierge } from "@/types/content";
import {
  canManageConcierges,
  evenShiftTimes,
  isShiftId,
  morningFirst,
  nextShiftChange,
  parseConcierge,
  parseShifts,
  pinError,
  shiftRanges,
  sortConcierges,
  titleCaseName,
  secondsUntil,
  shiftEndingSoon,
} from "./concierges";

describe("canManageConcierges", () => {
  it("la administración y el super administrador siempre; el comité solo si lo habilitan", () => {
    const committeeGrants = ["conciergeCommitteeManage"] as const;
    expect(canManageConcierges({ role: "admin" })).toBe(true);
    expect(canManageConcierges({ role: "superadmin" })).toBe(true);
    expect(canManageConcierges({ role: "committee" })).toBe(false);
    expect(canManageConcierges({ role: "committee", committeeGrants })).toBe(true);
    expect(canManageConcierges({ role: "concierge", committeeGrants })).toBe(false);
    expect(canManageConcierges({ role: "resident", committeeGrants })).toBe(false);
  });
});

describe("titleCaseName", () => {
  it("deja cada palabra con mayúscula inicial", () => {
    expect(titleCaseName("  juan   CARLOS ")).toBe("Juan Carlos");
    expect(titleCaseName("pérez-cotapos")).toBe("Pérez-Cotapos");
    expect(titleCaseName("o'higgins")).toBe("O'Higgins");
    expect(titleCaseName("ñuñez")).toBe("Ñuñez");
  });
});

describe("parseConcierge", () => {
  it("normaliza el RUT y el nombre", () => {
    expect(parseConcierge({ rut: "12.345.678-5", firstName: "juan carlos", lastName: "PÉREZ" })).toEqual({
      ok: true,
      input: { rut: "12345678-5", firstName: "Juan Carlos", lastName: "Pérez" },
    });
  });

  it("devuelve el error de cada campo", () => {
    const parsed = parseConcierge({ rut: "12.345.678-9", firstName: "", lastName: "R2" });
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.fieldErrors.rut).toMatch(/RUT no es válido/);
    expect(parsed.fieldErrors.firstName).toBe("Este campo es requerido");
    expect(parsed.fieldErrors.lastName).toMatch(/solo lleva letras/);
  });

  it("el RUT es obligatorio", () => {
    const parsed = parseConcierge({ rut: "", firstName: "Ana", lastName: "Soto" });
    expect(parsed.ok || parsed.fieldErrors.rut).toBe("Este campo es requerido");
  });
});

describe("pinError", () => {
  it("exige solo dígitos y el largo de la comunidad", () => {
    expect(pinError("", 4)).toBe("Este campo es requerido");
    expect(pinError("12a4", 4)).toBe("El PIN solo lleva números.");
    expect(pinError("123", 4)).toBe("El PIN tiene 4 dígitos.");
    expect(pinError("123456", 6)).toBeNull();
  });
});

describe("parseShifts", () => {
  it("calcula todas las horas desde el primer turno", () => {
    expect(parseShifts("2", "08:00")).toEqual({ ok: true, times: ["08:00", "20:00"] });
    expect(parseShifts("3", "07:00")).toEqual({ ok: true, times: ["07:00", "15:00", "23:00"] });
  });

  it("rechaza una cantidad que no se ofrece o una hora inválida", () => {
    expect(parseShifts("5", "08:00").ok).toBe(false);
    expect(parseShifts("2", "8:00").ok).toBe(false);
    expect(parseShifts("2", "").ok).toBe(false);
  });
});

describe("isShiftId", () => {
  it("acepta solo un uuid", () => {
    expect(isShiftId("4f1c2b8e-1d2a-4c3b-9e8f-0a1b2c3d4e5f")).toBe(true);
    expect(isShiftId("no-es-un-uuid")).toBe(false);
    expect(isShiftId(undefined)).toBe(false);
  });
});

describe("sortConcierges", () => {
  const concierge = (firstName: string, status: Concierge["status"]): Concierge => ({
    id: firstName,
    rut: "1-9",
    firstName,
    lastName: "Soto",
    status,
    hasPin: false,
    lockedUntil: null,
    createdAt: "2026-12-01T12:00:00.000Z",
    hasPasskey: false,
    kind: "regular",
    photo: null,
  });

  it("pone primero a los pendientes y al final a los dados de baja", () => {
    const sorted = sortConcierges([
      concierge("Bruno", "inactive"),
      concierge("Carla", "approved"),
      concierge("Ana", "approved"),
      concierge("Pedro", "pending"),
    ]);
    expect(sorted.map((c) => c.firstName)).toEqual(["Pedro", "Ana", "Carla", "Bruno"]);
  });
});

describe("nextShiftChange", () => {
  const timeZone = "America/Santiago";

  it("termina en el próximo cambio de turno del mismo día", () => {
    // * 10:00 en Santiago (UTC-3 en diciembre) → el turno termina a las 20:00, 23:00 UTC.
    const end = nextShiftChange(new Date("2026-12-09T13:00:00Z"), ["08:00", "20:00"], timeZone);
    expect(end.toISOString()).toBe("2026-12-09T23:00:00.000Z");
  });

  it("pasada la última hora, termina al día siguiente", () => {
    const end = nextShiftChange(new Date("2026-12-10T01:00:00Z"), ["08:00", "20:00"], timeZone);
    expect(end.toISOString()).toBe("2026-12-10T11:00:00.000Z");
  });
});

describe("evenShiftTimes y shiftRanges", () => {
  it("reparte los turnos en partes iguales desde el primero", () => {
    expect(evenShiftTimes("08:00", 1)).toEqual(["08:00"]);
    expect(evenShiftTimes("08:00", 2)).toEqual(["08:00", "20:00"]);
    expect(evenShiftTimes("07:00", 3)).toEqual(["07:00", "15:00", "23:00"]);
    expect(evenShiftTimes("08:00", 4)).toEqual(["08:00", "14:00", "20:00", "02:00"]);
  });

  it("muestra primero el turno de la mañana", () => {
    expect(morningFirst(["02:00", "08:00", "14:00", "20:00"])).toEqual(["08:00", "14:00", "20:00", "02:00"]);
    expect(morningFirst(["08:00", "20:00"])).toEqual(["08:00", "20:00"]);
    expect(morningFirst(["00:00", "03:00"])).toEqual(["00:00", "03:00"]);
  });

  it("cada turno termina cuando empieza el siguiente", () => {
    expect(shiftRanges(["08:00", "20:00"])).toEqual([
      { start: "08:00", end: "20:00" },
      { start: "20:00", end: "08:00" },
    ]);
    expect(shiftRanges(["08:00"])).toEqual([{ start: "08:00", end: "08:00" }]);
  });
});

describe("secondsUntil", () => {
  it("cuenta los segundos hasta el cambio de turno, al menos uno", () => {
    const now = new Date("2026-12-09T10:00:00Z");
    expect(secondsUntil(now, new Date("2026-12-09T11:30:00Z"))).toBe(5400);
    expect(secondsUntil(now, now)).toBe(1);
  });
});

describe("shiftEndingSoon", () => {
  const endsAt = new Date("2026-12-09T11:00:00Z");
  it("avisa desde 5 minutos antes del cambio de turno", () => {
    expect(shiftEndingSoon(new Date("2026-12-09T10:54:59Z"), endsAt)).toBe(false);
    expect(shiftEndingSoon(new Date("2026-12-09T10:55:00Z"), endsAt)).toBe(true);
    expect(shiftEndingSoon(new Date("2026-12-09T11:00:00Z"), endsAt)).toBe(false);
  });
});
