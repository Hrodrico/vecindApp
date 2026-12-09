import { describe, expect, it } from "vitest";
import { defaultRetention, parseRetention, retentionChanges } from "./retention";

const form = (values: Record<string, string>) => (key: string) => values[key] ?? null;

describe("parseRetention", () => {
  it("acepta las opciones", () => {
    const result = parseRetention(
      form({ visitors: "12", frequentVisitors: "18", reservations: "24", audit: "18", inactivePeople: "48" }),
    );
    expect(result).toEqual({
      ok: true,
      settings: { visitors: 12, frequentVisitors: 18, reservations: 24, audit: 18, inactivePeople: 48 },
    });
  });

  it("rechaza un plazo fuera de las opciones o vacío", () => {
    expect(parseRetention(form({ visitors: "6", frequentVisitors: "18", reservations: "18", audit: "18" }))).toEqual({
      ok: false,
      message: 'Elige un plazo para "Registro de visitas": 12, 18, 24, 48 meses.',
    });
    expect(parseRetention(form({ visitors: "12" })).ok).toBe(false);
  });
});

describe("retentionChanges", () => {
  it("nombra solo los plazos que cambiaron", () => {
    const before = defaultRetention();
    expect(retentionChanges(before, { ...before, audit: 24 })).toEqual(["Auditoría: 24 meses"]);
    expect(retentionChanges(before, before)).toEqual([]);
  });

  it("parte en 18 meses, y 48 para las personas dadas de baja", () => {
    expect(defaultRetention()).toEqual({
      reservations: 18,
      visitors: 18,
      frequentVisitors: 18,
      audit: 18,
      inactivePeople: 48,
    });
  });
});
