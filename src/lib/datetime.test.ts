import { describe, expect, it } from "vitest";
import {
  addDays,
  dayLabel,
  floorToSlot,
  formatDuration,
  formatMoment,
  formatRange,
  localDate,
  localTime,
  startOfLocalDay,
  zonedToUtc,
} from "./datetime";

const TZ = "America/Santiago";

describe("zonedToUtc", () => {
  it("convierte una hora local de verano (UTC-3)", () => {
    expect(zonedToUtc("2026-12-01", "18:30", TZ)?.toISOString()).toBe("2026-12-01T21:30:00.000Z");
  });

  it("convierte una hora local de invierno (UTC-4)", () => {
    expect(zonedToUtc("2026-07-01", "18:30", TZ)?.toISOString()).toBe("2026-07-01T22:30:00.000Z");
  });

  it("es la inversa de localDate y localTime", () => {
    const instant = zonedToUtc("2026-12-31", "23:30", TZ);
    expect(instant && localDate(instant, TZ)).toBe("2026-12-31");
    expect(instant && localTime(instant, TZ)).toBe("23:30");
  });

  it("rechaza formatos inválidos", () => {
    expect(zonedToUtc("01-12-2026", "18:30", TZ)).toBeNull();
    expect(zonedToUtc("2026-12-01", "25:00", TZ)).toBeNull();
    expect(zonedToUtc("2026-13-01", "10:00", TZ)).toBeNull();
  });
});

describe("localDate", () => {
  it("usa el día del condominio aunque en UTC ya sea mañana", () => {
    expect(localDate(new Date("2026-12-02T01:00:00Z"), TZ)).toBe("2026-12-01");
  });
});

describe("addDays", () => {
  it("cruza fin de mes y de año", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("floorToSlot", () => {
  it("redondea hacia abajo al bloque", () => {
    expect(floorToSlot(new Date("2026-12-01T15:47:00Z"), 30).toISOString()).toBe("2026-12-01T15:30:00.000Z");
  });
});

describe("dayLabel", () => {
  it("nombra hoy y mañana", () => {
    expect(dayLabel("2026-12-01", "2026-12-01", "es-CL")).toBe("Hoy");
    expect(dayLabel("2026-12-02", "2026-12-01", "es-CL")).toBe("Mañana");
  });

  it("muestra el día de la semana y la fecha para los demás", () => {
    expect(dayLabel("2026-12-03", "2026-12-01", "es-CL")).toMatch(/jue.*3.*dic/i);
  });
});

describe("formatRange", () => {
  const now = new Date("2026-12-01T15:00:00Z");

  it("muestra el día y las horas locales", () => {
    expect(formatRange(new Date("2026-12-01T21:00:00Z"), new Date("2026-12-02T01:00:00Z"), now, "es-CL", TZ)).toBe(
      "Hoy, 18:00 – 22:00",
    );
  });

  it("marca cuando termina al día siguiente", () => {
    expect(formatRange(new Date("2026-12-02T02:00:00Z"), new Date("2026-12-02T04:00:00Z"), now, "es-CL", TZ)).toBe(
      "Hoy, 23:00 – 01:00 (+1)",
    );
  });
});

describe("formatDuration", () => {
  it.each([
    [30, "30 min"],
    [60, "1 h"],
    [90, "1 h 30 min"],
    [480, "8 h"],
  ])("%i minutos → %s", (minutes, text) => {
    expect(formatDuration(minutes)).toBe(text);
  });
});

describe("startOfLocalDay", () => {
  it("devuelve las 00:00 locales en UTC", () => {
    // * 02:30 UTC del 2 de diciembre es aún 1 de diciembre en Santiago (UTC-3 en verano).
    expect(startOfLocalDay(new Date("2026-12-02T02:30:00Z"), "America/Santiago").toISOString()).toBe(
      "2026-12-01T03:00:00.000Z",
    );
  });
});

describe("formatMoment", () => {
  it("dice el día relativo a hoy y la hora local", () => {
    const now = new Date("2026-12-01T15:00:00Z");
    expect(formatMoment(new Date("2026-12-01T13:15:00Z"), now, "es-CL", "America/Santiago")).toBe("Hoy, 10:15");
    expect(formatMoment(new Date("2026-12-02T12:00:00Z"), now, "es-CL", "America/Santiago")).toBe("Mañana, 09:00");
  });
});
