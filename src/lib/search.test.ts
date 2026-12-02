import { describe, expect, it } from "vitest";
import { matchesSearch, normalizeSearch, searchWords } from "./search";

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
});
