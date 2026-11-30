import { describe, expect, it } from "vitest";
import { telHref, whatsappHref } from "./contact";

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
