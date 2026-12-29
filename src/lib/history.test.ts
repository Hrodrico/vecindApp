import { describe, expect, it } from "vitest";
import { historyHref, parseHistorySearch } from "./history";

// * En Santiago (UTC-3 en verano) todavía es 28 de diciembre.
const options = { now: new Date("2026-12-29T02:00:00Z"), timeZone: "America/Santiago", defaultDays: 7 };

describe("parseHistorySearch", () => {
  it("sin fechas, los últimos días hasta hoy en la zona del condominio, completos", () => {
    const search = parseHistorySearch({}, options);
    expect(search).toMatchObject({ from: "2026-12-22", to: "2026-12-28", today: "2026-12-28", query: "" });
    expect(search.range?.from.toISOString()).toBe("2026-12-22T03:00:00.000Z");
    expect(search.range?.to.toISOString()).toBe("2026-12-29T03:00:00.000Z");
  });

  it("usa las fechas y la búsqueda de la URL", () => {
    const search = parseHistorySearch({ desde: "2026-12-01", hasta: "2026-12-02", buscar: "  casa 4 " }, options);
    expect(search).toMatchObject({ from: "2026-12-01", to: "2026-12-02", query: "casa 4" });
  });

  it("ignora una fecha que no sirve o repetida", () => {
    const search = parseHistorySearch({ desde: "ayer", hasta: ["2026-12-01", "2026-12-02"] }, options);
    expect(search).toMatchObject({ from: "2026-12-22", to: "2026-12-28" });
  });

  it("ignora una fecha que no existe", () => {
    const search = parseHistorySearch({ desde: "2026-02-31", hasta: "2026-12-10" }, options);
    expect(search).toMatchObject({ from: "2026-12-04", to: "2026-12-10" });
  });

  it("sin período si las fechas están al revés", () => {
    expect(parseHistorySearch({ desde: "2026-12-10", hasta: "2026-12-01" }, options).range).toBeNull();
  });
});

describe("historyHref", () => {
  const search = parseHistorySearch({ desde: "2026-12-01", hasta: "2026-12-02", buscar: "casa 4" }, options);

  it("conserva la búsqueda y agrega la página desde la segunda", () => {
    expect(historyHref("/visitas/historial", search, 1)).toBe(
      "/visitas/historial?desde=2026-12-01&hasta=2026-12-02&buscar=casa+4",
    );
    expect(historyHref("/visitas/historial", { ...search, query: "" }, 2)).toBe(
      "/visitas/historial?desde=2026-12-01&hasta=2026-12-02&pagina=2",
    );
  });
});
