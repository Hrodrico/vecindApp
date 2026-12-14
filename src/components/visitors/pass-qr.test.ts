import { describe, expect, it } from "vitest";
import { passFileName } from "./pass-qr";

describe("passFileName", () => {
  it("lleva la fecha y la hora con segundos, siempre con dos dígitos", () => {
    expect(passFileName(new Date(2026, 11, 14, 11, 39, 5))).toBe("qr-de-visita-20261214113905.png");
    expect(passFileName(new Date(2027, 0, 2, 3, 4, 6))).toBe("qr-de-visita-20270102030406.png");
  });
});
