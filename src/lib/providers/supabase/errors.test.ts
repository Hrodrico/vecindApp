import { describe, expect, it } from "vitest";
import { changeError } from "./errors";

describe("changeError", () => {
  it("una regla de la base se explica tal cual, en vez de caer como error inesperado", () => {
    expect(changeError("enviar el recordatorio", { code: "22023", message: "Ya enviaste 5 avisos hoy." })).toEqual({
      ok: false,
      message: "Ya enviaste 5 avisos hoy.",
    });
  });

  it("lo inesperado se lanza", () => {
    expect(() => changeError("guardar", { code: "XX000", message: "boom" })).toThrow("No se pudo guardar");
  });
});
