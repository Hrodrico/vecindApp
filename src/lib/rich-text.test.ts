import { describe, expect, it } from "vitest";
import { parseRichText, stripRichText } from "./rich-text";

describe("parseRichText", () => {
  it("reconoce negrita, cursiva y tachado como en WhatsApp", () => {
    expect(parseRichText("Hola *vecinos*, _bienvenidos_ ~ayer~")).toEqual([
      { text: "Hola " },
      { text: "vecinos", bold: true },
      { text: ", " },
      { text: "bienvenidos", italic: true },
      { text: " " },
      { text: "ayer", strike: true },
    ]);
  });

  it("acepta **negrita** con emojis y signos", () => {
    expect(parseRichText("🎈 **¡Celebramos el Día del Niño!** 🎉")).toEqual([
      { text: "🎈 " },
      { text: "¡Celebramos el Día del Niño!", bold: true },
      { text: " 🎉" },
    ]);
  });

  it("combina marcas", () => {
    expect(parseRichText("*_importante_*")).toEqual([{ text: "importante", bold: true, italic: true }]);
  });

  it("deja tal cual lo que no es formato", () => {
    for (const text of [
      "archivo_final_v2",
      "correo_de@demo.invalid",
      "2 * 3 * 4",
      "* suelto *",
      "*sin cerrar",
      "*una\nlínea*",
    ]) {
      expect(parseRichText(text)).toEqual([{ text }]);
    }
  });
});

describe("stripRichText", () => {
  it("quita las marcas para el extracto", () => {
    expect(stripRichText("**Comité** de _Administración_")).toBe("Comité de Administración");
  });
});
