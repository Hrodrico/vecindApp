import { describe, expect, it } from "vitest";
import { exactOption, matchesExactNumbers, matchesSearch, normalizeSearch, searchOptions, searchWords } from "./search";

describe("búsqueda", () => {
  it("normaliza sin tildes, en minúsculas y con un solo espacio", () => {
    expect(normalizeSearch("  José   PÉREZ ")).toBe("jose perez");
  });

  it("separa palabras sin puntos ni guiones (RUT y patentes)", () => {
    expect(searchWords("12.345.678-5 bbcc-12")).toEqual(["123456785", "bbcc12"]);
    expect(searchWords("   ")).toEqual([]);
  });

  it("coincide si están todas las palabras; sin palabras, siempre", () => {
    expect(matchesSearch("casa 7 jose perez bbcc12", ["perez", "bbcc12"])).toBe(true);
    expect(matchesSearch("casa 7 jose perez", ["soto"])).toBe(false);
    expect(matchesSearch(undefined, [])).toBe(true);
  });

  it("un número busca esa casa exacta: la 4 no trae la 14 ni la 40", () => {
    expect(matchesExactNumbers("casa 4", ["4"])).toBe(true);
    expect(matchesExactNumbers("casa 14", ["4"])).toBe(false);
    expect(matchesExactNumbers("casa 40", ["casa", "4"])).toBe(false);
    expect(matchesExactNumbers("casa 04", ["4"])).toBe(true);
    expect(matchesExactNumbers("depto 14b", ["dep"])).toBe(true);
  });

  const units = ["Casa 1", "Casa 14", "Casa 114", "Casa 140", "Depto 14B"].map((label) => ({ label }));
  const labels = (options: { label: string }[]) => options.map((option) => option.label);

  it("ordena las opciones por número: el mismo, luego los que empiezan con él y al final el resto", () => {
    expect(labels(searchOptions(units, "14"))).toEqual(["Casa 14", "Depto 14B", "Casa 140", "Casa 114"]);
    expect(labels(searchOptions(units, "casa 14"))).toEqual(["Casa 14", "Casa 140", "Casa 114"]);
    expect(labels(searchOptions(units, ""))).toEqual(labels(units));
    expect(searchOptions(units, "99")).toEqual([]);
  });

  it("elige la opción solo si no hay duda", () => {
    expect(exactOption(units, "1")?.label).toBe("Casa 1");
    expect(exactOption(units, "casa 140")?.label).toBe("Casa 140");
    expect(exactOption(units, "depto")?.label).toBe("Depto 14B");
    // * "14" está en la Casa 14 y en el Depto 14B: no se adivina.
    expect(exactOption(units, "14")).toBeUndefined();
    expect(exactOption(units, "casa")).toBeUndefined();
  });
});
