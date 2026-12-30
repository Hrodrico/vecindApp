import { describe, expect, it } from "vitest";
import { MAX_PET_REPORT_PLACE, parsePetReport, petReminderText, petReportTitle } from "./pet-reports";

describe("avisos de los vecinos", () => {
  it("pide qué pasó, qué mascota es y dónde", () => {
    const fields = { kind: "loose", species: "cat", place: " En la plaza " };
    expect(parsePetReport(fields)).toEqual({
      ok: true,
      input: { kind: "loose", species: "cat", place: "En la plaza" },
    });
    for (const wrong of [
      { kind: "leash" },
      { species: "rabbit" },
      { place: "  " },
      { place: "a".repeat(MAX_PET_REPORT_PLACE + 1) },
    ])
      expect(parsePetReport({ ...fields, ...wrong }).ok).toBe(false);
  });

  it("el título concuerda con el tipo", () => {
    expect(petReportTitle({ kind: "loose", species: "dog" })).toBe("Perro suelto");
    expect(petReportTitle({ kind: "loose", species: "other" })).toBe("Mascota suelta");
    expect(petReportTitle({ kind: "waste", species: "cat" })).toBe("Fecas de gato");
  });

  it("el recordatorio dice que va a todas las casas con esa mascota", () => {
    expect(petReminderText("cat").body).toContain("a todas las casas con gatos");
  });
});
