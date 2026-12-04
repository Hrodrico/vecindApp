import { describe, expect, it } from "vitest";
import { formatPlate, normalizePlate, plateInput } from "./plate";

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

describe("plateInput", () => {
  it("pone mayúsculas y un solo guion entre letras y números, en autos y motos", () => {
    expect(plateInput("bbcc12")).toBe("BBCC-12");
    expect(plateInput("bb--cc · 12")).toBe("BBCC-12");
    expect(plateInput("ab1234")).toBe("AB-1234");
    expect(plateInput("abc12")).toBe("ABC-12");
    expect(plateInput("ab123")).toBe("AB-123");
  });

  it("mientras se escribe, el guion llega con el primer número y se va al borrarlo", () => {
    expect(plateInput("BBCC")).toBe("BBCC");
    expect(plateInput("BBCC1")).toBe("BBCC-1");
    expect(plateInput("BBCC-")).toBe("BBCC");
  });

  it("solo deja escribir lo que calza con una patente chilena", () => {
    expect(plateInput("BBCCD12")).toBe("BBCC");
    expect(plateInput("BBCC123")).toBe("BBCC-12");
    expect(plateInput("ABC123")).toBe("ABC-12");
    expect(plateInput("AB12345")).toBe("AB-1234");
    expect(plateInput("BBCC12X")).toBe("BBCC-12");
    expect(plateInput("A1")).toBe("A");
    expect(plateInput("12")).toBe("");
  });

  it("una extranjera va en mayúsculas, sin separadores y hasta 8 caracteres", () => {
    expect(plateInput("ab 123 cd", { foreign: true })).toBe("AB123CD");
    expect(plateInput("abc-1234", { foreign: true })).toBe("ABC1234");
    expect(plateInput("1234 abc", { foreign: true })).toBe("1234ABC");
    expect(plateInput("ABCDE12345", { foreign: true })).toBe("ABCDE123");
  });
});
