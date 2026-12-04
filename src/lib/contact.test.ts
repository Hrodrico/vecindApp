import { describe, expect, it } from "vitest";
import { normalizeEmail, normalizePhone, telHref, whatsappHref, phoneInput } from "./contact";

describe("telHref", () => {
  it("al chileno le agrega el 56; el extranjero queda con su código", () => {
    expect(telHref("9 1234 5678")).toBe("tel:+56912345678");
    expect(telHref("2 2345 6789")).toBe("tel:+56223456789");
    expect(telHref("+56 9 1234 5678")).toBe("tel:+56912345678");
    expect(telHref("+58 412 1234567")).toBe("tel:+584121234567");
  });
});

describe("whatsappHref", () => {
  it("usa solo los dígitos, con el código de país", () => {
    expect(whatsappHref("9 1234 5678")).toBe("https://wa.me/56912345678");
    expect(whatsappHref("+56 9 1234-5678")).toBe("https://wa.me/56912345678");
    expect(whatsappHref("+58 412 1234567")).toBe("https://wa.me/584121234567");
  });
});

describe("normalizeEmail", () => {
  it("quita espacios, pasa a minúsculas y rechaza lo que no es correo", () => {
    expect(normalizeEmail(" Ana_ Perez@Demo.invalid ")).toBe("ana_perez@demo.invalid");
    expect(normalizeEmail("sin arroba")).toBeNull();
  });
});

describe("normalizePhone", () => {
  it("deja los chilenos como 9 1234 5678, con o sin el 56", () => {
    expect(normalizePhone("56912345678")).toBe("9 1234 5678");
    expect(normalizePhone("+56 9 1234 5678")).toBe("9 1234 5678");
    expect(normalizePhone("912345678")).toBe("9 1234 5678");
    expect(normalizePhone("1234")).toBeNull();
  });
});

describe("phoneInput", () => {
  it("agrega los espacios del chileno mientras se escribe", () => {
    expect(phoneInput("9")).toBe("9");
    expect(phoneInput("97214")).toBe("9 7214");
    expect(phoneInput("972145566")).toBe("9 7214 5566");
    expect(phoneInput("9-7214-5566 cel")).toBe("9 7214 5566");
    expect(phoneInput("9721455661")).toBe("9 7214 5566");
  });

  it("si se pega con el 56 adelante, se lo quita", () => {
    expect(phoneInput("56972145566")).toBe("9 7214 5566");
  });

  it("con + es extranjero y queda como se escribió", () => {
    expect(phoneInput("+58 412 1234567")).toBe("+58 412 1234567");
    expect(phoneInput("+58  412-123")).toBe("+58 412123");
  });
});
