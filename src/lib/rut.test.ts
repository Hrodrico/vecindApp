import { describe, expect, it } from "vitest";
import { formatDocument, formatRut, normalizeForeignId, normalizeRut, rutCheckDigit } from "./rut";

describe("rutCheckDigit", () => {
  it("calcula el dígito verificador, incluidos 0 y K", () => {
    expect(rutCheckDigit("12345678")).toBe("5");
    expect(rutCheckDigit("11111111")).toBe("1");
    expect(rutCheckDigit("10000013")).toBe("K");
    expect(rutCheckDigit("6")).toBe("K");
    expect(rutCheckDigit("10000004")).toBe("0");
  });
});

describe("normalizeRut", () => {
  it("acepta el RUT escrito con o sin puntos, guion y espacios", () => {
    expect(normalizeRut("12.345.678-5")).toBe("12345678-5");
    expect(normalizeRut("123456785")).toBe("12345678-5");
    expect(normalizeRut(" 10000013 k ")).toBe("10000013-K");
  });

  it("rechaza un dígito verificador incorrecto o un formato inválido", () => {
    expect(normalizeRut("12.345.678-9")).toBeNull();
    expect(normalizeRut("abc")).toBeNull();
    expect(normalizeRut("")).toBeNull();
  });
});

describe("formatRut", () => {
  it("agrega los puntos para mostrarlo", () => {
    expect(formatRut("12345678-5")).toBe("12.345.678-5");
    expect(formatRut("6-K")).toBe("6-K");
  });
});

describe("documento extranjero", () => {
  it("normaliza el pasaporte y rechaza lo que no sirve", () => {
    expect(normalizeForeignId(" aab-123.456 ")).toBe("AAB123456");
    expect(normalizeForeignId("ab1")).toBeNull();
    expect(normalizeForeignId("Ñandú123")).toBeNull();
  });

  it("muestra RUT o documento", () => {
    expect(formatDocument({ rut: "12345678-5" })).toBe("RUT 12.345.678-5");
    expect(formatDocument({ foreignId: "AAB123456" })).toBe("Documento AAB123456");
    expect(formatDocument({})).toBeUndefined();
  });
});
