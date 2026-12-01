import { describe, expect, it } from "vitest";
import { formatPlate, normalizePlate } from "./plate";

describe("normalizePlate", () => {
  it("acepta los formatos chilenos de autos y motos, escritos de cualquier forma", () => {
    expect(normalizePlate("bbcc-12")).toBe("BBCC12");
    expect(normalizePlate("BB·CC·12")).toBe("BBCC12");
    expect(normalizePlate("ab 1234")).toBe("AB1234");
    expect(normalizePlate("BCD-12")).toBe("BCD12");
    expect(normalizePlate("AB-123")).toBe("AB123");
  });

  it("rechaza lo que no es una patente chilena", () => {
    expect(normalizePlate("A1")).toBeNull();
    expect(normalizePlate("1234AB")).toBeNull();
    expect(normalizePlate("ABCDE1")).toBeNull();
    expect(normalizePlate("AB123CD")).toBeNull();
  });

  it("con patente extranjera acepta otros formatos", () => {
    expect(normalizePlate("AB 123 CD", { foreign: true })).toBe("AB123CD");
    expect(normalizePlate("A1", { foreign: true })).toBeNull();
  });
});

describe("formatPlate", () => {
  it("separa letras y números con guion", () => {
    expect(formatPlate("BBCC12")).toBe("BBCC-12");
    expect(formatPlate("AB1234")).toBe("AB-1234");
    expect(formatPlate("BCD12")).toBe("BCD-12");
  });

  it("deja una extranjera tal cual", () => {
    expect(formatPlate("AB123CD")).toBe("AB123CD");
  });
});
