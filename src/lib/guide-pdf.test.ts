import { readFileSync } from "node:fs";
import { join } from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PDFName, type PDFDict } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { GUIDE_PDF_IMAGE_DIR, guideSections } from "./guide";
import { guidePdf, pdfGuideText, type GuidePdfInput } from "./guide-pdf";
import { balanced, embedPdfFonts, PDF_FONT_DIR, PDF_FONT_FILES, printable } from "./pdf-brand";

const read = (...path: string[]) => new Uint8Array(readFileSync(join(process.cwd(), ...path)));
const fonts = {
  regular: read(PDF_FONT_DIR, PDF_FONT_FILES.regular),
  semibold: read(PDF_FONT_DIR, PDF_FONT_FILES.semibold),
  bold: read(PDF_FONT_DIR, PDF_FONT_FILES.bold),
};

const input: GuidePdfInput = {
  title: "Guía de prueba",
  subtitle: "Paso a paso",
  edition: "Edición 2027",
  brand: {
    name: "Demo",
    fullName: "Condominio Demo",
    colors: {
      primary: "#0B4A58",
      success: "#1E7A3E",
      background: "#FBFAF7",
      foreground: "#13262B",
      muted: "#52646A",
    },
    mark: null,
    cover: null,
  },
  fonts,
  copyright: "© 2027 Producto",
  device: "mobile",
  sections: [
    { id: "uno", title: "Primera tarea", steps: [{ text: "Toca los tres puntos (⋮)." }], tip: "Con calma." },
    {
      id: "dos",
      title: "Segunda tarea",
      intro: "Para qué sirve.",
      steps: Array.from({ length: 60 }, (_, i) => ({ text: `Paso ${i + 1} con un texto que ocupa espacio.` })),
      options: [{ name: "Liberar", text: "Termina la reserva." }],
    },
  ],
  faqs: [{ topic: "Tema", question: "¿Cómo → se hace?", answer: "Así." }],
  image: async () => null,
};

const load = async (value: Partial<GuidePdfInput> = {}) => PDFDocument.load(await guidePdf({ ...input, ...value }));

describe("guidePdf", () => {
  it("parte cada tarea en su página y sigue en otra si no cabe", async () => {
    const pdf = await load();
    // * Portada, contenido, primera tarea, la segunda en al menos dos y las preguntas.
    expect(pdf.getPageCount()).toBeGreaterThanOrEqual(6);
    expect(pdf.getTitle()).toBe("Guía de prueba · Demo");
  });

  it("sin preguntas, no agrega su página", async () => {
    expect((await load({ faqs: [] })).getPageCount()).toBe((await load()).getPageCount() - 1);
  });

  it("cada línea del contenido lleva a la página de su tarea", async () => {
    const pdf = await load();
    const pages = pdf.getPages().map(({ ref }) => ref.toString());
    const annots = pdf.getPage(1).node.Annots()!;
    const targets = Array.from({ length: annots.size() }, (_, i) => {
      const [ref] = String(annots.lookup(i, Object as never as typeof PDFDict).get(PDFName.of("Dest"))).match(
        /\d+ \d+ R/,
      )!;
      return pages.indexOf(ref);
    });
    expect(targets).toEqual([2, 3, pages.length - 1]);
  });

  it("con captura, en celular o en computador, la tarea cabe en su página", async () => {
    const image = async () => read(GUIDE_PDF_IMAGE_DIR, "reservar.jpg");
    const wide = async () => read(GUIDE_PDF_IMAGE_DIR, "admin-inicio.jpg");
    const sections = input.sections.slice(0, 1);
    expect((await load({ sections, faqs: [], image })).getPageCount()).toBe(3);
    expect((await load({ sections, faqs: [], image: wide, device: "desktop" })).getPageCount()).toBe(3);
  });

  it("el contenido cabe en una página aunque tenga muchas tareas", async () => {
    for (const count of [18, 19, 20, 21, 22, 23]) {
      const sections = Array.from({ length: count }, (_, i) => ({ ...input.sections[0], id: `t${i}` }));
      expect((await load({ sections, faqs: [] })).getPageCount(), `${count} tareas`).toBe(2 + count);
    }
  });

  it("si por poco no caben en una página, las preguntas van más juntas", async () => {
    const faqs = (count: number) =>
      Array.from({ length: count }, (_, i) => ({ topic: "Tema", question: `¿Pregunta ${i}?`, answer: "Así." }));
    const pages = async (count: number) => (await load({ faqs: faqs(count) })).getPageCount();
    // * Con la separación normal (48 puntos cada una) caben 11.
    expect(await pages(13)).toBe(await pages(1));
    expect(await pages(20)).toBe((await pages(1)) + 1);
  });

  it("la tarea que se ilustra con el ícono de la app existe en la guía", () => {
    expect(guideSections.some(({ id }) => id === "instalar")).toBe(true);
  });
});

describe("printable", () => {
  it("quita lo que la fuente no dibuja y conserva tildes, eñes y comillas", async () => {
    const { regular } = await embedPdfFonts(await PDFDocument.create(), fonts);
    expect(printable(regular, "¿Año, “día” y pingüino? 🐶")).toBe("¿Año, “día” y pingüino? ");
  });
});

describe("embedPdfFonts", () => {
  it("cada carácter usa el dibujo cuyo ancho queda en el PDF (el $ de las letras gruesas no)", async () => {
    const embedded = await embedPdfFonts(await PDFDocument.create(), fonts);
    for (const [name, file] of Object.entries(fonts) as [keyof typeof fonts, Uint8Array][]) {
      const source = fontkit.create(file as Buffer);
      for (const code of embedded[name].getCharacterSet()) {
        const char = String.fromCodePoint(code);
        const id = source.glyphForCodePoint(code).id.toString(16).padStart(4, "0").toUpperCase();
        expect(embedded[name].encodeText(char).asString(), `${name} ${char}`).toBe(id);
      }
    }
  });
});

describe("balanced", () => {
  it("reparte el título sin dejar una palabra sola ni agregar líneas", async () => {
    const { bold } = await embedPdfFonts(await PDFDocument.create(), fonts);
    expect(balanced(bold, "Guía completa para vecinos", 42, 440)).toEqual(["Guía completa", "para vecinos"]);
    expect(balanced(bold, "Guía", 42, 440)).toEqual(["Guía"]);
  });
});

describe("pdfGuideText", () => {
  it("pasa a palabras los símbolos que la fuente no dibuja", () => {
    expect(pdfGuideText("Toca los tres puntos (⋮) junto al nombre.")).toBe("Toca los tres puntos junto al nombre.");
    expect(pdfGuideText("Compartir → “Agregar”")).toBe("Compartir > “Agregar”");
  });
});
