import { describe, expect, it } from "vitest";
import {
  parseRichText,
  stripRichText,
  toggleMark,
  type MarkKind,
  parseRichBlocks,
  parseInline,
  toggleLines,
  continueLine,
} from "./rich-text";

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

describe("parseRichBlocks", () => {
  it("separa párrafos, viñetas, números y citas", () => {
    expect(parseRichBlocks("Hola\n- uno\n* dos\n\n1. primero\n2. segundo\n> citado\n> sigue\nFin")).toEqual([
      { kind: "text", text: "Hola" },
      { kind: "bullets", items: ["uno", "dos"] },
      { kind: "numbers", start: 1, items: ["primero", "segundo"] },
      { kind: "quote", text: "citado\nsigue" },
      { kind: "text", text: "Fin" },
    ]);
  });

  it("*negrita* al inicio de la línea no es una viñeta, y una lista puede partir en otro número", () => {
    expect(parseRichBlocks("*Importante* hoy")).toEqual([{ kind: "text", text: "*Importante* hoy" }]);
    expect(parseRichBlocks("3) tres\n4) cuatro")).toEqual([{ kind: "numbers", start: 3, items: ["tres", "cuatro"] }]);
  });

  it("conserva las líneas en blanco entre párrafos", () => {
    expect(parseRichBlocks("uno\n\ndos")).toEqual([{ kind: "text", text: "uno\n\ndos" }]);
  });
});

describe("parseInline", () => {
  it("las direcciones web son enlaces, sin la puntuación final ni marcas adentro", () => {
    expect(parseInline("Ver https://example.com/a_b_c. *Listo*")).toEqual([
      { text: "Ver " },
      { text: "https://example.com/a_b_c", href: "https://example.com/a_b_c" },
      { text: ". " },
      { text: "Listo", bold: true },
    ]);
  });

  it("un emoji pegado a la dirección no es parte del enlace", () => {
    expect(parseInline("https://example.com/a🥳")).toEqual([
      { text: "https://example.com/a", href: "https://example.com/a" },
      { text: "🥳" },
    ]);
  });

  it("solo http y https", () => {
    expect(parseInline("javascript:alert(1)")).toEqual([{ text: "javascript:alert(1)" }]);
  });
});

describe("stripRichText con líneas", () => {
  it("deja las viñetas como • y quita el > de las citas", () => {
    expect(stripRichText("- *uno*\n> dos")).toBe("• uno\ndos");
  });
});

describe("toggleLines", () => {
  it("pone viñetas en cada línea con texto de la selección y las quita si ya las tienen", () => {
    const text = "uno\n\ndos";
    const on = toggleLines(text, 0, text.length, "bullets");
    expect(on.text).toBe("- uno\n\n- dos");
    expect(toggleLines(on.text, 0, on.text.length, "bullets").text).toBe(text);
  });

  it("numera desde 1 y reemplaza la viñeta por el número", () => {
    expect(toggleLines("- a\n- b", 0, 7, "numbers").text).toBe("1. a\n2. b");
  });

  it("sin selección, la línea del cursor; en una línea vacía deja el inicio con el cursor al final", () => {
    expect(toggleLines("hola\nmundo", 7, 7, "quote")).toEqual({ text: "hola\n> mundo", start: 12, end: 12 });
    const empty = toggleLines("", 0, 0, "bullets");
    expect(empty).toEqual({ text: "- ", start: 2, end: 2 });
    expect(toggleLines(empty.text, 2, 2, "bullets").text).toBe("");
  });
});

describe("continueLine", () => {
  it("Enter en una lista sigue con la viñeta o el número siguiente", () => {
    expect(continueLine("- uno", 5)).toEqual({ text: "- uno\n- ", start: 8, end: 8 });
    expect(continueLine("2. dos", 6)?.text).toBe("2. dos\n3. ");
    expect(continueLine("> cita", 6)?.text).toBe("> cita\n> ");
  });

  it("Enter en una línea sin texto termina la lista; fuera de una lista, nada", () => {
    expect(continueLine("- uno\n- ", 8)).toEqual({ text: "- uno\n", start: 6, end: 6 });
    expect(continueLine("hola", 4)).toBeNull();
  });
});
