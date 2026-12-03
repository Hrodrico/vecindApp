import { describe, expect, it } from "vitest";
import { normalizeEmail, normalizePhone, telHref, whatsappHref, phoneInput } from "./contact";

describe("telHref", () => {
  it("quita espacios y conserva el +", () => {
    expect(telHref("+56 9 1234 5678")).toBe("tel:+56912345678");
  });

  it("acepta números sin código de país", () => {
    expect(telHref("2 2345 6789")).toBe("tel:223456789");
  });
});

describe("whatsappHref", () => {
  it("usa solo los dígitos", () => {
    expect(whatsappHref("+56 9 1234-5678")).toBe("https://wa.me/56912345678");
  });
});

describe("normalizeEmail", () => {
  it("quita espacios, pasa a minúsculas y rechaza lo que no es correo", () => {
    expect(normalizeEmail(" Ana_ Perez@Demo.invalid ")).toBe("ana_perez@demo.invalid");
    expect(normalizeEmail("sin arroba")).toBeNull();
  });
});

describe("normalizePhone", () => {
  it("formatea celulares chilenos con o sin el 56", () => {
    expect(normalizePhone("56912345678")).toBe("+56 9 1234 5678");
    expect(normalizePhone("9 1234 5678")).toBe("+56 9 1234 5678");
    expect(normalizePhone("1234")).toBeNull();
  });
});

describe("phoneInput", () => {
  it("deja números, espacios y un + al inicio", () => {
    expect(phoneInput("+56 9 7214 5566")).toBe("+56 9 7214 5566");
    expect(phoneInput("9-7214-5566 cel")).toBe("972145566 ");
    expect(phoneInput("56+9")).toBe("569");
  });
});
