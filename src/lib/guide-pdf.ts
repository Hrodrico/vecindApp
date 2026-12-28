import { PDFDocument, type PDFFont, type PDFImage, type PDFPage, type RGB } from "pdf-lib";
import { GUIDE_PDF_PHONE_RATIO, stepLetter, type GuideDevice, type GuideFaqView, type GuideSection } from "@/lib/guide";
import {
  drawBranch,
  drawCover,
  drawPageHeader,
  drawPhone,
  drawWindow,
  embedPdfFonts,
  finishPages,
  lift,
  numberCircle,
  PDF_BOTTOM,
  PDF_MARGIN,
  PDF_PAGE,
  PDF_TOP,
  PDF_WIDTH,
  pdfPalette,
  phoneHeight,
  printable,
  roundedBox,
  windowHeight,
  type PdfBrand,
  type PdfFontFiles,
} from "@/lib/pdf-brand";
import { wrap } from "@/lib/pdf-text";

/**
 * * La guía de uso en PDF (A4), para descargarla o imprimirla: portada, contenido, una tarea por página con sus pasos,
 * * su captura, sus opciones y su nota, y al final las preguntas frecuentes por tema. La letra es más grande que la de
 * * un documento común, porque la lee gente de todas las edades. La imagen (portada, encabezado, marcos) vive en
 * * `lib/pdf-brand.ts`.
 */

const BODY = 13;
const LEADING = 18;
/** Sangría del texto de un paso, a la derecha de su letra. */
const STEP_INDENT = 30;
/** El celular va al lado de los pasos, con este ancho. */
const PHONE = { width: 160, gap: 26 };
/** Alto máximo de una captura de computador, y lo más que se achica para que lo que sigue quepa en la página. */
const WINDOW_HEIGHT = { max: 330, min: 165 };
/** Ancho del nombre de cada opción, a la izquierda de su explicación. */
const OPTION_NAME = 150;
/** La tarea que se ilustra con el ícono de la app en un celular: la pantalla de inicio no se puede capturar. */
const INSTALL_SECTION = "instalar";

export type GuidePdfInput = {
  /** Ej: "Guía de la administración". */
  title: string;
  /** Bajo el título de la portada. */
  subtitle: string;
  /** Al pie de la portada, tras el nombre del condominio. Ej: "Edición 2027". */
  edition: string;
  brand: PdfBrand;
  fonts: PdfFontFiles;
  /** Pie de cada página, ej: "© 2027 Comunitara". */
  copyright: string;
  /** Las capturas de los vecinos van en un celular; las demás, en una ventana de computador. */
  device: GuideDevice;
  sections: Pick<GuideSection, "id" | "title" | "intro" | "steps" | "options" | "tip">[];
  faqs: Pick<GuideFaqView, "topic" | "question" | "answer">[];
  /** Captura en JPG de una sección; sin ella (o si no se pudo leer), la sección va solo con texto. */
  image: (id: string) => Promise<Uint8Array | null>;
};

/** Los símbolos que la fuente no dibuja, en palabras: "los tres puntos (⋮)" y "Compartir → Agregar". */
export const pdfGuideText = (text: string) =>
  text
    .replace(/ ?\(⋮\)/g, "")
    .replace(/⋮/g, "tres puntos")
    .replace(/→/g, ">");

export async function guidePdf(input: GuidePdfInput): Promise<Uint8Array> {
  const { brand } = input;
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${input.title} · ${brand.name}`, { showInWindowTitleBar: true });
  pdf.setLanguage("es-CL");
  pdf.setCreator(brand.name);
  const fonts = await embedPdfFonts(pdf, input.fonts);
  const palette = pdfPalette(brand.colors);
  const assets = { fonts, palette, brand };
  const mark = brand.mark && (await pdf.embedPng(brand.mark.primary));

  const cover = pdf.addPage([PDF_PAGE.width, PDF_PAGE.height]);
  await drawCover(pdf, cover, assets, {
    title: input.title,
    subtitle: input.subtitle,
    footer: `${brand.fullName}  ·  ${input.edition}`,
  });

  let page: PDFPage = cover;
  let y = PDF_TOP;
  const newPage = () => {
    page = pdf.addPage([PDF_PAGE.width, PDF_PAGE.height]);
    drawPageHeader(page, assets, mark);
    y = PDF_TOP;
  };
  /** Pasa a otra página si no quedan `height` puntos. */
  const need = (height: number) => {
    if (y - height < PDF_BOTTOM) newPage();
  };
  /** La portada no lleva número: el contenido es la página 1. */
  const pageNumber = () => pdf.getPageCount() - 1;

  type Style = { font?: PDFFont; size?: number; leading?: number; x?: number; width?: number; color?: RGB };
  const linesOf = (text: string, { font = fonts.regular, size = BODY, x = PDF_MARGIN, width }: Style = {}) =>
    wrap(font, printable(font, pdfGuideText(text)), size, width ?? PDF_PAGE.width - PDF_MARGIN - x);
  const heightOf = (text: string, style: Style = {}) => linesOf(text, style).length * (style.leading ?? LEADING);
  /** Un párrafo completo, con salto de página entre líneas si hace falta. */
  const paragraph = (text: string, style: Style = {}) => {
    const { font = fonts.regular, size = BODY, leading = LEADING, x = PDF_MARGIN, color = palette.ink } = style;
    for (const line of linesOf(text, style)) {
      need(leading);
      y -= leading;
      page.drawText(line, { x, y: y + lift(leading, size), size, font, color });
    }
  };

  /** Un paso con su letra; lo que va antes de los dos puntos ("iPhone:") queda destacado. */
  const step = (text: string, letter: string, width: number) => {
    const x = PDF_MARGIN + STEP_INDENT;
    const style = { x, width: width - STEP_INDENT };
    const lead = /^\p{L}+:/u.exec(text)?.[0];
    need(heightOf(text, style));
    const top = y;
    numberCircle(page, letter, {
      x: PDF_MARGIN + 10,
      y: y - LEADING / 2,
      radius: 9.5,
      font: fonts.bold,
      fill: palette.mintStrong,
      color: palette.primary,
    });
    if (!lead) paragraph(text, style);
    else {
      // * La palabra destacada es algo más ancha: las líneas se cortan con ese margen.
      const extra = fonts.bold.widthOfTextAtSize(lead, BODY) - fonts.regular.widthOfTextAtSize(lead, BODY);
      const [first, ...rest] = linesOf(text, { x, width: style.width - extra });
      const baseline = top - LEADING + lift(LEADING, BODY);
      page.drawText(lead, { x, y: baseline, size: BODY, font: fonts.bold, color: palette.ink });
      page.drawText(first.slice(lead.length), {
        x: x + fonts.bold.widthOfTextAtSize(lead, BODY),
        y: baseline,
        size: BODY,
        font: fonts.regular,
        color: palette.ink,
      });
      y -= LEADING;
      for (const line of rest) paragraph(line, style);
    }
    y -= 9;
  };

  type Section = GuidePdfInput["sections"][number];
  const optionStyles = {
    name: { font: fonts.semibold, x: PDF_MARGIN, width: OPTION_NAME - 14 },
    text: { x: PDF_MARGIN + OPTION_NAME },
  };
  const optionHeight = ({ name, text }: NonNullable<Section["options"]>[number]) =>
    Math.max(heightOf(name, optionStyles.name), heightOf(text, optionStyles.text)) + 11;
  const tipStyle = { x: PDF_MARGIN + 48, width: PDF_WIDTH - 64 };
  const tipHeight = (tip: string) => heightOf(tip, tipStyle) + LEADING + 26;
  /** Cuánto ocupan las opciones y la nota de una tarea, con sus espacios. */
  const restHeight = ({ options = [], tip }: Section) =>
    (options.length ? 40 : 0) +
    options.reduce((sum, option) => sum + optionHeight(option), 0) +
    (tip ? 16 + tipHeight(tip) : 0);

  const drawOptions = (options: NonNullable<Section["options"]>) => {
    const title = (text: string) => {
      paragraph(text, { font: fonts.bold, size: 15, leading: 22, color: palette.primary });
      y -= 4;
    };
    y -= 14;
    need(26 + optionHeight(options[0]));
    title("Qué significa cada opción");
    for (const option of options) {
      const height = optionHeight(option);
      const before = page;
      need(height);
      if (page !== before) title("Qué significa cada opción (continuación)");
      page.drawLine({
        start: { x: PDF_MARGIN, y },
        end: { x: PDF_PAGE.width - PDF_MARGIN, y },
        thickness: 0.6,
        color: palette.rule,
      });
      const top = y;
      y = top - 5;
      paragraph(option.name, optionStyles.name);
      y = top - 5;
      paragraph(option.text, { ...optionStyles.text, color: palette.muted });
      y = top - height;
    }
  };

  const drawTip = (tip: string) => {
    const height = tipHeight(tip);
    y -= 16;
    need(height);
    const top = y;
    roundedBox(page, { x: PDF_MARGIN, y: top - height, width: PDF_WIDTH, height }, 12, { color: palette.mint });
    numberCircle(page, "i", {
      x: PDF_MARGIN + 26,
      y: top - 13 - LEADING / 2,
      radius: 11,
      font: fonts.bold,
      fill: palette.primary,
      color: palette.white,
    });
    y = top - 13;
    paragraph("Ten en cuenta", { ...tipStyle, font: fonts.bold, color: palette.primary });
    paragraph(tip, tipStyle);
    y = top - height;
  };

  const phoneStyle = { palette, font: fonts.bold };
  /** La pantalla de inicio de un celular con el ícono de la app. */
  const drawHomeScreen = (box: { x: number; y: number; width: number; height: number }) =>
    drawPhone(page, box, phoneStyle, ({ screen }) => {
      page.drawRectangle({ ...screen, color: palette.mintStrong });
      const side = 64;
      const icon = { x: screen.x + (screen.width - side) / 2, y: screen.y + screen.height * 0.6, width: side };
      roundedBox(page, { ...icon, height: side }, 17, { color: palette.primary });
      if (lightMark) {
        const size = lightMark.scaleToFit(side - 14, side - 14);
        page.drawImage(lightMark, {
          ...size,
          x: icon.x + (side - size.width) / 2,
          y: icon.y + (side - size.height) / 2,
        });
      }
      const [name] = wrap(fonts.semibold, printable(fonts.semibold, brand.name), 12, screen.width - 12);
      page.drawText(name, {
        x: screen.x + (screen.width - fonts.semibold.widthOfTextAtSize(name, 12)) / 2,
        y: icon.y - 18,
        size: 12,
        font: fonts.semibold,
        color: palette.ink,
      });
      // * Los espacios de otras apps, para que se reconozca la pantalla de inicio.
      const dock = 28;
      const gap = (screen.width - 12 - dock * 4) / 5;
      roundedBox(page, { x: screen.x + 6, y: screen.y + 12, width: screen.width - 12, height: dock + 14 }, 14, {
        color: palette.mint,
      });
      for (const slot of [0, 1, 2, 3]) {
        const x = screen.x + 6 + gap + slot * (dock + gap);
        roundedBox(page, { x, y: screen.y + 19, width: dock, height: dock }, 7, { color: palette.paper });
      }
    });
  const lightMark =
    brand.mark && input.sections.some(({ id }) => id === INSTALL_SECTION) ? await pdf.embedPng(brand.mark.light) : null;

  const drawDesktop = (image: PDFImage, rest: number) => {
    const ratio = image.height / image.width;
    const free = y - PDF_BOTTOM - rest - 12;
    const max = free >= WINDOW_HEIGHT.min ? Math.min(free, WINDOW_HEIGHT.max) : WINDOW_HEIGHT.max;
    const width = Math.min(PDF_WIDTH, (max - windowHeight(0, ratio)) / ratio);
    const height = windowHeight(width, ratio);
    y -= 8;
    need(height);
    y -= height;
    drawWindow(page, { x: PDF_MARGIN + (PDF_WIDTH - width) / 2, y, width, height }, palette, image);
    y -= 4;
  };

  // * El contenido: los números de página se completan al final, cuando ya se sabe dónde quedó cada tarea.
  newPage();
  drawBranch(page, palette);
  paragraph("Contenido", { font: fonts.bold, size: 32, leading: 44, color: palette.primary });
  y -= 12;
  const entries: { page: PDFPage; y: number; target?: { page: PDFPage; number: number } }[] = [];
  const index = [...input.sections.map(({ title }) => title), ...(input.faqs.length ? ["Preguntas frecuentes"] : [])];
  // * Las filas se separan para llenar la página; con muchas tareas quedan más juntas. El punto
  // * de holgura evita que, por el redondeo, la última pase sola a otra página.
  const row = Math.max(26, Math.min(34, (y - PDF_BOTTOM - 1) / index.length));
  for (const [position, title] of index.entries()) {
    need(row);
    y -= row;
    const x = PDF_MARGIN + 42;
    numberCircle(page, String(position + 1), {
      x: PDF_MARGIN + 13,
      y: y + row / 2,
      radius: 11,
      font: fonts.semibold,
      fill: palette.mintStrong,
      color: palette.primary,
    });
    // * Un título cabe en una línea: deja a la derecha el espacio del número de página.
    const [line] = linesOf(title, { x, width: PDF_WIDTH - 90 });
    page.drawText(line, { x, y: y + row / 2 - 4.5, size: BODY, font: fonts.regular, color: palette.ink });
    entries.push({ page, y });
  }

  /** Parte una tarea en página nueva, con su número y su título. */
  const startTask = (title: string, position: number) => {
    newPage();
    entries[position].target = { page, number: pageNumber() };
    const style = { font: fonts.bold, size: 22, leading: 28, x: PDF_MARGIN + 52, color: palette.primary };
    const height = Math.max(36, heightOf(title, style));
    const top = y;
    numberCircle(page, String(position + 1), {
      x: PDF_MARGIN + 18,
      y: top - height / 2,
      radius: 18,
      font: fonts.bold,
      fill: palette.primary,
      color: palette.white,
    });
    y = top - (height - heightOf(title, style)) / 2;
    paragraph(title, style);
    y = top - height - 12;
  };

  // * Cada tarea parte en su propia página: se puede imprimir o entregar solo la que se necesita.
  for (const [position, section] of input.sections.entries()) {
    startTask(section.title, position);
    const bytes = await input.image(section.id);
    const image = bytes && (await pdf.embedJpg(bytes));
    const home = !image && section.id === INSTALL_SECTION;
    const phone = home || (image && input.device === "mobile");
    const start = page;
    const top = y;
    let phoneBottom = y;
    if (phone) {
      const height = phoneHeight(PHONE.width, image ? image.height / image.width : GUIDE_PDF_PHONE_RATIO);
      const box = { x: PDF_PAGE.width - PDF_MARGIN - PHONE.width, y: top - height, width: PHONE.width, height };
      if (image) drawPhone(page, box, phoneStyle, ({ app }) => page.drawImage(image, app));
      else drawHomeScreen(box);
      phoneBottom = box.y;
    }
    const width = phone ? PDF_WIDTH - PHONE.width - PHONE.gap : PDF_WIDTH;
    if (section.intro) {
      paragraph(section.intro, { width, color: palette.muted });
      y -= 12;
    }
    for (const [number, { text }] of section.steps.entries()) step(text, stepLetter(number), width);
    // * Lo que sigue va a todo el ancho, bajo el celular (si los pasos no pasaron ya a otra página).
    if (page === start) y = Math.min(y, phoneBottom);
    if (image && !phone) drawDesktop(image, restHeight(section));
    if (section.options?.length) drawOptions(section.options);
    if (section.tip) drawTip(section.tip);
  }

  if (input.faqs.length) {
    startTask("Preguntas frecuentes", index.length - 1);
    const groups = [...Map.groupBy(input.faqs, (faq) => faq.topic)];
    const spacing = { leading: LEADING, topic: 6, afterTopic: 14, faq: 12 };
    const compact = { leading: 16, topic: 3, afterTopic: 9, faq: 8 };
    const faqsHeight = ({ leading, topic, afterTopic, faq }: typeof spacing) =>
      groups.length * (topic + 4 + LEADING + afterTopic) +
      input.faqs.reduce(
        (sum, { question, answer }) =>
          sum +
          faq +
          heightOf(question, { x: PDF_MARGIN + 14, font: fonts.semibold, leading }) +
          heightOf(answer, { x: PDF_MARGIN + 14, leading }),
        0,
      );
    // * Si por poco no caben en la página, van más juntas: que no quede una pregunta sola en otra hoja.
    const free = y - PDF_BOTTOM;
    const gaps = faqsHeight(spacing) > free && faqsHeight(compact) <= free ? compact : spacing;
    const answer = { x: PDF_MARGIN + 14, leading: gaps.leading };
    const question = { ...answer, font: fonts.semibold };
    const faqHeight = (faq: (typeof input.faqs)[number]) =>
      heightOf(faq.question, question) + heightOf(faq.answer, answer);
    for (const [topic, faqs] of groups) {
      // * El tema nunca queda solo al pie: reserva también su primera pregunta.
      need(42 + faqHeight(faqs[0]));
      y -= gaps.topic;
      roundedBox(page, { x: PDF_MARGIN, y: y - 26, width: PDF_WIDTH, height: 26 }, 8, { color: palette.mint });
      y -= 4;
      paragraph(topic, { ...answer, leading: LEADING, font: fonts.bold, color: palette.primary });
      y -= gaps.afterTopic;
      for (const faq of faqs) {
        need(faqHeight(faq));
        paragraph(faq.question, question);
        paragraph(faq.answer, { ...answer, color: palette.muted });
        y -= gaps.faq;
      }
    }
  }

  for (const { page: from, y: bottom, target } of entries) {
    if (!target) continue;
    const number = String(target.number);
    from.drawText(number, {
      x: PDF_PAGE.width - PDF_MARGIN - 40 - fonts.semibold.widthOfTextAtSize(number, BODY),
      y: bottom + row / 2 - 4.5,
      size: BODY,
      font: fonts.semibold,
      color: palette.primary,
    });
    // * Cada fila lleva a su página al tocarla.
    from.node.addAnnot(
      pdf.context.register(
        pdf.context.obj({
          Type: "Annot",
          Subtype: "Link",
          Rect: [PDF_MARGIN, bottom, PDF_PAGE.width - PDF_MARGIN, bottom + row],
          Border: [0, 0, 0],
          Dest: [target.page.ref, "Fit"],
        }),
      ),
    );
  }

  finishPages(pdf, assets, input.copyright);
  return pdf.save();
}
