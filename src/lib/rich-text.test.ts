import { describe, expect, it } from "vitest";
import { parseRichText, stripRichText, toggleMark, type MarkKind } from "./rich-text";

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

describe("toggleMark", () => {
  const apply = (text: string, kind: MarkKind = "bold") => {
    // * El texto entre [ y ] es la selección.
    const start = text.indexOf("[");
    const end = text.indexOf("]") - 1;
    const edit = toggleMark(text.replace("[", "").replace("]", ""), start, end, kind);
    return `${edit.text.slice(0, edit.start)}[${edit.text.slice(edit.start, edit.end)}]${edit.text.slice(edit.end)}`;
  };

  it("marca lo seleccionado y deja la selección sobre el resultado", () => {
    expect(apply("Hay [corte] de agua")).toBe("Hay [*corte*] de agua");
    expect(apply("Hay [corte] de agua", "italic")).toBe("Hay [_corte_] de agua");
    expect(apply("Hay [corte] de agua", "strike")).toBe("Hay [~corte~] de agua");
  });

  it("deja afuera los espacios de los bordes y completa la palabra", () => {
    expect(apply("Hay[ corte ]de agua")).toBe("Hay [*corte*] de agua");
    expect(apply("Hay co[rt]e de agua")).toBe("Hay [*corte*] de agua");
  });

  it("quita la marca si ya la tiene, por dentro o por fuera de la selección", () => {
    expect(apply("Hay [*corte*] de agua")).toBe("Hay [corte] de agua");
    expect(apply("Hay *[corte]* de agua")).toBe("Hay [corte] de agua");
    expect(apply("Hay **[corte]** de agua")).toBe("Hay [corte] de agua");
    expect(apply("Hay _[corte]_ de agua", "italic")).toBe("Hay [corte] de agua");
  });

  it("en varias líneas marca cada una (la marca no cruza líneas) y lo deshace igual", () => {
    expect(apply("[uno\n\ndos]")).toBe("[*uno*\n\n*dos*]");
    expect(apply("[*uno*\n\n*dos*]")).toBe("[uno\n\ndos]");
  });

  it("sin selección deja el par con el cursor al medio; otra vez, lo quita", () => {
    expect(apply("Hola []")).toBe("Hola *[]*");
    expect(apply("Hola *[]*")).toBe("Hola []");
  });

  it("el resultado se ve con formato", () => {
    const edit = toggleMark("Hay corte de agua", 4, 9, "bold");
    expect(parseRichText(edit.text)).toContainEqual({ text: "corte", bold: true });
  });
});
