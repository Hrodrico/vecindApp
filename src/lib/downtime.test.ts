import { describe, expect, it } from "vitest";
import {
  backAt,
  reasonLine,
  reasonText,
  canDismissNotice,
  dismissedValue,
  downtimeStage,
  downtimeWindow,
  noticeDismissed,
  parseDowntime,
  parseReason,
} from "./downtime";
import type { Downtime } from "@/types/content";

const tz = "America/Santiago";
const format = { locale: "es-CL", timeZone: tz };
// * Diciembre en Santiago: UTC-3. Sábado 19 de diciembre de 2026, de 22:00 a 23:00.
const downtime: Downtime = {
  id: "d1",
  startsAt: "2026-12-20T01:00:00.000Z",
  endsAt: "2026-12-20T02:00:00.000Z",
  noticeDays: 2,
  reason: null,
};
const at = (iso: string) => new Date(iso);

describe("downtimeStage", () => {
  it("sin mantención no hay nada", () => {
    expect(downtimeStage(null, at("2026-12-16T12:00:00Z"), tz)).toBe("none");
  });

  it("programada, sin aviso hasta los días de anticipación", () => {
    expect(downtimeStage(downtime, at("2026-12-16T12:00:00Z"), tz)).toBe("scheduled");
    // * Jueves 17, primera hora local: dos días antes del sábado 19.
    expect(downtimeStage(downtime, at("2026-12-17T03:30:00Z"), tz)).toBe("notice");
  });

  it("en curso desde el inicio hasta el término", () => {
    expect(downtimeStage(downtime, at("2026-12-20T01:00:00Z"), tz)).toBe("active");
    expect(downtimeStage(downtime, at("2026-12-20T02:00:00Z"), tz)).toBe("none");
  });

  it("encendida a mano sigue hasta apagarla", () => {
    const manual = { ...downtime, endsAt: null, noticeDays: 0 };
    expect(downtimeStage(manual, at("2027-01-30T00:00:00Z"), tz)).toBe("active");
  });
});

describe("aviso oculto", () => {
  it("se oculta hasta el día siguiente", () => {
    const now = at("2026-12-17T15:00:00Z");
    const cookie = dismissedValue(downtime.id, now, tz);
    expect(noticeDismissed(cookie, downtime, now, tz)).toBe(true);
    expect(noticeDismissed(cookie, downtime, at("2026-12-18T15:00:00Z"), tz)).toBe(false);
  });

  it("el día de la mantención no se puede ocultar", () => {
    const day = at("2026-12-19T15:00:00Z");
    expect(canDismissNotice(downtime, day, tz)).toBe(false);
    expect(noticeDismissed(dismissedValue(downtime.id, day, tz), downtime, day, tz)).toBe(false);
  });
});

describe("textos", () => {
  it("el mismo día", () => {
    expect(downtimeWindow(downtime, format)).toBe("el sábado 19 de diciembre de 22:00 a 23:00");
  });

  it("pasada la medianoche", () => {
    expect(downtimeWindow({ ...downtime, endsAt: "2026-12-20T04:00:00.000Z" }, format)).toBe(
      "desde el sábado 19 de diciembre a las 22:00 hasta el domingo 20 de diciembre a las 01:00",
    );
  });

  it("hasta cuándo, en la página", () => {
    expect(backAt(downtime, at("2026-12-20T01:10:00Z"), format)).toBe("Volvemos a las 23:00.");
    expect(backAt({ endsAt: null }, at("2026-12-20T01:10:00Z"), format)).toBe("Volvemos lo antes posible.");
  });
});

describe("motivo con formato", () => {
  it("guarda la lista con sus líneas", () => {
    expect(parseReason("- Módulo de Mantención  \r\n- Módulo de Encomiendas\n\n\n\nGracias")).toEqual({
      ok: true,
      reason: "- Módulo de Mantención\n- Módulo de Encomiendas\n\nGracias",
    });
  });

  it("una frase lleva punto; una lista queda tal cual", () => {
    expect(reasonText("Mejoras en Encomiendas")).toBe("Mejoras en Encomiendas.");
    expect(reasonText("- Mantención\n- Encomiendas")).toBe("- Mantención\n- Encomiendas");
    expect(reasonText(null)).toBe("Trabajos de mejora y mantención.");
  });

  it("en la campana va en una línea, sin marcas", () => {
    expect(reasonLine("- *Mantención*\n- Encomiendas")).toBe("• Mantención • Encomiendas");
  });
});

describe("parseDowntime", () => {
  const now = at("2026-12-16T12:00:00Z");
  const form = (values: Record<string, string>) => (field: string) =>
    ({ date: "2026-12-19", start: "22:00", end: "23:00", noticeDays: "2", reason: "", ...values })[field] ?? "";

  it("convierte a UTC con la zona del condominio", () => {
    expect(parseDowntime(form({ reason: "  Mejoras   en Encomiendas " }), now, tz)).toEqual({
      ok: true,
      input: {
        startsAt: "2026-12-20T01:00:00.000Z",
        endsAt: "2026-12-20T02:00:00.000Z",
        noticeDays: 2,
        reason: "Mejoras en Encomiendas",
      },
    });
  });

  it("si termina a una hora menor, es al día siguiente", () => {
    const parsed = parseDowntime(form({ start: "23:00", end: "01:00" }), now, tz);
    expect(parsed.ok && parsed.input.endsAt).toBe("2026-12-20T04:00:00.000Z");
  });

  it("pide los campos y un inicio más adelante", () => {
    expect(parseDowntime(form({ date: "", start: "9", noticeDays: "5" }), now, tz)).toEqual({
      ok: false,
      errors: {
        date: "Elige el día.",
        start: "Escribe la hora de inicio, ej: 22:00.",
        noticeDays: "Elige cuándo avisar.",
      },
    });
    expect(parseDowntime(form({ date: "2026-12-16", start: "08:00" }), now, tz)).toEqual({
      ok: false,
      errors: { start: "Debe empezar más adelante." },
    });
  });

  it("limita el motivo", () => {
    expect(parseReason("x".repeat(501)).ok).toBe(false);
    expect(parseReason("   ")).toEqual({ ok: true, reason: null });
  });
});
