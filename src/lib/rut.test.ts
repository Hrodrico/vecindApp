import { describe, expect, it } from "vitest";
import { formatDocument, formatRut, normalizeForeignId, normalizeRut, rutCheckDigit, rutInput } from "./rut";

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

describe("rutInput", () => {
  it("deja números, puntos, guion y la K final, en mayúscula", () => {
    expect(rutInput("12.345.678-5")).toBe("12.345.678-5");
    expect(rutInput("10.000.013-k")).toBe("10.000.013-K");
    expect(rutInput("6k")).toBe("6K");
  });

  it("quita letras, espacios y otros signos mientras se escribe", () => {
    expect(rutInput("12a3b4")).toBe("1234");
    expect(rutInput("12 345 678 5")).toBe("123456785");
    expect(rutInput("RUT: 12.345.678-5")).toBe("12.345.678-5");
  });

  it("no acepta una K en medio del número", () => {
    expect(rutInput("12K345")).toBe("12345");
  });

  it("corta en el largo de un RUT con puntos y guion", () => {
    expect(rutInput("12.345.678-55555")).toBe("12.345.678-5");
  });
});
