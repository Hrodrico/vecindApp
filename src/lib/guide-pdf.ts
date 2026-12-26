import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import type { GuideFaqView, GuideSection } from "@/lib/guide";
import { INK, wrap, writer } from "@/lib/pdf-text";

/**
 * * La guía de uso en PDF (A4), para descargarla o imprimirla: portada con el contenido, una tarea tras otra con sus
 * * pasos, sus opciones y su captura, y al final las preguntas frecuentes. La letra es más grande que la de un
 * * documento común, porque la lee gente de todas las edades.
 */

const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = 56;
const WIDTH = PAGE.width - MARGIN * 2;
/** Hasta dónde baja el contenido: más abajo va el pie. */
const BOTTOM = 72;
const BODY = 13;
const LEADING = 19;
const MUTED = rgb(0.32, 0.36, 0.38);
const RULE = rgb(0.82, 0.82, 0.8);
/** Alto máximo de una captura: la de celular se lee bien y la página no queda para una sola imagen. */
const IMAGE_MAX_HEIGHT = 330;
/** Lo más que se achica una captura para que lo que sigue quepa en la misma página. */
const IMAGE_MIN_HEIGHT = 190;

export type GuidePdfInput = {
  /** Ej: "Guía de la administración". */
  title: string;
  communityName: string;
  /** Pie de cada página, ej: "© 2026 Comunitara". */
  copyright: string;
  /** Color principal del condominio, en hex. */
  color: string;
  sections: Pick<GuideSection, "id" | "title" | "intro" | "steps" | "options" | "tip">[];
  faqs: Pick<GuideFaqView, "topic" | "question" | "answer">[];
  /** Captura en JPG de una sección; sin ella (o si no se pudo leer), la sección va solo con texto. */
  image: (id: string) => Promise<Uint8Array | null>;
};

/** Los símbolos que las fuentes del PDF no escriben, en palabras: "los tres puntos (⋮)" y "Compartir → Agregar". */
export const pdfGuideText = (text: string) =>
  text
    .replace(/ ?\(⋮\)/g, "")
    .replace(/⋮/g, "tres puntos")
    .replace(/→/g, ">");

function hexColor(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255);
  return rgb(r, g, b);
}

export async function guidePdf(input: GuidePdfInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${input.title} · ${input.communityName}`, { showInWindowTitleBar: true });
  pdf.setLanguage("es-CL");
  pdf.setCreator(input.communityName);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const color = hexColor(input.color);

  let page: PDFPage = pdf.addPage([PAGE.width, PAGE.height]);
  let y = PAGE.height - MARGIN;
  const newPage = () => {
    page = pdf.addPage([PAGE.width, PAGE.height]);
    y = PAGE.height - MARGIN;
  };
  /** Pasa a otra página si no quedan `height` puntos. */
  const need = (height: number) => {
    if (y - height < BOTTOM) newPage();
  };

  type Style = { font?: PDFFont; size?: number; leading?: number; indent?: number; color?: ReturnType<typeof rgb> };
  const linesOf = (text: string, { font = regular, size = BODY, indent = 0 }: Style = {}) =>
    wrap(font, pdfGuideText(text), size, WIDTH - indent);
  /** Un párrafo completo, con salto de página entre líneas si hace falta. */
  const paragraph = (text: string, style: Style = {}) => {
    const { font = regular, size = BODY, leading = LEADING, indent = 0, color: ink = INK } = style;
    for (const line of linesOf(text, style)) {
      need(leading);
      y -= leading;
      writer(page)(line, { x: MARGIN + indent, y, size, font, color: ink });
    }
  };
  /** Título que nunca queda solo al pie: reserva también espacio para lo que sigue. */
  const heading = (text: string, size: number, following = 60) => {
    const style = { font: bold, size, leading: size * 1.3, color };
    need(linesOf(text, style).length * style.leading + following);
    paragraph(text, style);
  };

  // * Portada: qué guía es y su contenido, con la página de cada tarea (se completa al final).
  y -= 24;
  paragraph(input.communityName, { size: 14, color: MUTED });
  y -= 4;
  heading(input.title, 28);
  y -= 10;
  paragraph("Explica paso a paso cómo usar la app. No hace falta leerla entera: busca abajo lo que necesitas.", {
    color: MUTED,
  });
  y -= 18;
  paragraph("Contenido", { font: bold, size: 17, leading: 24 });
  y -= 4;
  const entries: { title: string; page: PDFPage; y: number; target?: number }[] = [];
  const index = [...input.sections.map(({ title }) => title), ...(input.faqs.length ? ["Preguntas frecuentes"] : [])];
  for (const title of index) {
    // * Un título cabe en una línea: deja a la derecha el espacio del número de página.
    const [line] = wrap(regular, pdfGuideText(title), BODY, WIDTH - 40);
    need(23);
    y -= 23;
    writer(page)(line, { x: MARGIN, y, size: BODY, font: regular });
    entries.push({ title, page, y });
  }

  /** Cuánto ocupan las opciones y la nota de una tarea, con sus espacios. */
  const restHeight = ({ options = [], tip }: GuidePdfInput["sections"][number]) =>
    (options.length ? 32 : 0) +
    options.reduce((sum, option) => sum + 5 + LEADING * (1 + linesOf(option.text, { indent: 14 }).length), 0) +
    (tip ? 30 + LEADING * (1 + linesOf(tip, { indent: 28 }).length) : 0);

  /** La captura, más chica si así cabe en la página todo lo que sigue (`rest`): que una nota no quede sola en otra. */
  const drawImage = (image: PDFImage, rest: number) => {
    const free = y - BOTTOM - rest - 18;
    const maxHeight = free >= IMAGE_MIN_HEIGHT ? Math.min(free, IMAGE_MAX_HEIGHT) : IMAGE_MAX_HEIGHT;
    const scale = Math.min(WIDTH / image.width, maxHeight / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    need(height + 16);
    y -= height + 10;
    const box = { x: MARGIN + (WIDTH - width) / 2, y, width, height };
    page.drawImage(image, box);
    page.drawRectangle({ ...box, borderColor: RULE, borderWidth: 0.75 });
    y -= 6;
  };

  // * Cada tarea parte en su propia página: se puede imprimir o entregar solo la que se necesita.
  for (const [position, section] of input.sections.entries()) {
    newPage();
    entries[position].target = pdf.getPageCount();
    heading(section.title, 21);
    if (section.intro) {
      y -= 4;
      paragraph(section.intro, { color: MUTED });
    }
    y -= 10;
    for (const [step, { text }] of section.steps.entries()) {
      const lines = linesOf(text, { indent: 28 });
      need(lines.length * LEADING);
      writer(page)(`${step + 1}.`, { x: MARGIN, y: y - LEADING, size: BODY, font: bold, color });
      paragraph(text, { indent: 28 });
      y -= 7;
    }
    const bytes = await input.image(section.id);
    if (bytes) drawImage(await pdf.embedJpg(bytes), restHeight(section));
    if (section.options?.length) {
      y -= 10;
      need(80);
      paragraph("Qué significa cada opción", { font: bold, size: 15, leading: 22 });
      for (const option of section.options) {
        need(LEADING * (1 + linesOf(option.text, { indent: 14 }).length) + 5);
        y -= 5;
        paragraph(option.name, { font: bold, indent: 14 });
        paragraph(option.text, { indent: 14, color: MUTED });
      }
    }
    if (section.tip) {
      const height = linesOf(section.tip, { indent: 28 }).length * LEADING;
      y -= 14;
      need(height + LEADING + 16);
      const top = y;
      y -= 4;
      paragraph("Ten en cuenta", { font: bold, indent: 14 });
      paragraph(section.tip, { indent: 14 });
      y -= 8;
      page.drawRectangle({ x: MARGIN, y, width: 3, height: top - y, color });
    }
  }

  if (input.faqs.length) {
    newPage();
    entries[entries.length - 1].target = pdf.getPageCount();
    heading("Preguntas frecuentes", 21);
    for (const faq of input.faqs) {
      y -= 12;
      need((linesOf(faq.question, { font: bold }).length + linesOf(faq.answer).length) * LEADING);
      paragraph(faq.question, { font: bold });
      paragraph(faq.answer, { color: MUTED });
    }
  }

  for (const entry of entries) {
    const number = String(entry.target);
    const x = PAGE.width - MARGIN - bold.widthOfTextAtSize(number, BODY);
    writer(entry.page)(number, { x, y: entry.y, size: BODY, font: bold });
    entry.page.drawLine({
      start: { x: MARGIN, y: entry.y - 6 },
      end: { x: PAGE.width - MARGIN, y: entry.y - 6 },
      thickness: 0.5,
      color: RULE,
    });
  }
  const pages = pdf.getPages();
  for (const [position, item] of pages.entries()) {
    const write = writer(item);
    write(input.copyright, { x: MARGIN, y: 36, size: 10, font: regular, color: MUTED });
    const number = `Página ${position + 1} de ${pages.length}`;
    const x = PAGE.width - MARGIN - regular.widthOfTextAtSize(number, 10);
    write(number, { x, y: 36, size: 10, font: regular, color: MUTED });
  }
  return pdf.save();
}
