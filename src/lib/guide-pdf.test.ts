import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { guidePdf, pdfGuideText, type GuidePdfInput } from "./guide-pdf";

const input: GuidePdfInput = {
  title: "Guía de prueba",
  communityName: "Condominio Demo",
  copyright: "© 2026 Producto",
  color: "#0B4A58",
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

describe("guidePdf", () => {
  it("parte cada tarea en su página y sigue en otra si no cabe", async () => {
    const pdf = await PDFDocument.load(await guidePdf(input));
    // * Portada, primera tarea, la segunda en al menos dos y las preguntas.
    expect(pdf.getPageCount()).toBeGreaterThanOrEqual(5);
    expect(pdf.getTitle()).toBe("Guía de prueba · Condominio Demo");
  });

  it("sin preguntas, no agrega su página", async () => {
    const pages = async (value: GuidePdfInput) => (await PDFDocument.load(await guidePdf(value))).getPageCount();
    expect(await pages({ ...input, faqs: [] })).toBe((await pages(input)) - 1);
  });
});

describe("pdfGuideText", () => {
  it("pasa a palabras los símbolos que la fuente no escribe", () => {
    expect(pdfGuideText("Toca los tres puntos (⋮) junto al nombre.")).toBe("Toca los tres puntos junto al nombre.");
    expect(pdfGuideText("Compartir → “Agregar”")).toBe("Compartir > “Agregar”");
  });
});
