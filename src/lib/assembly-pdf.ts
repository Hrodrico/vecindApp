import { PDFDocument, type PDFPage } from "pdf-lib";
import {
  drawCover,
  drawLines,
  drawPageHeader,
  embedPdfFonts,
  finishPages,
  PDF_BOTTOM,
  PDF_MARGIN,
  PDF_PAGE,
  PDF_TOP,
  PDF_WIDTH,
  pdfPalette,
  printable,
  roundedBox,
  type PdfBrand,
  type PdfFontFiles,
  type PdfFonts,
} from "@/lib/pdf-brand";
import { wrap } from "@/lib/pdf-text";

/**
 * * El resumen para la asamblea en PDF (A4): portada, lo que cambió y, por área, sus números destacados y la tabla de
 * * los 12 meses. Con la misma imagen de las guías (`lib/pdf-brand.ts`). Recibe todo ya formateado.
 */

export type AssemblyPdfInput = {
  title: string;
  /** El período, ej: "De enero 2026 a diciembre 2026". */
  subtitle: string;
  /** Al pie de la portada, ej: "Datos hasta el 28 de diciembre de 2026". */
  dataUntil: string;
  brand: PdfBrand;
  fonts: PdfFontFiles;
  copyright: string;
  changes: string[];
  /** Nombre de cada mes; el último es el que está en curso. */
  months: string[];
  sections: {
    title: string;
    description: string;
    stats: { label: string; value: string; detail?: string }[];
    /** Una columna por indicador, con un valor por mes. */
    columns: { title: string; values: string[] }[];
  }[];
};

const RIGHT = PDF_PAGE.width - PDF_MARGIN;
const TEXT = { size: 12, leading: 17 };
const SMALL = { size: 10.5, leading: 14 };
const ROW = 21;
const MONTH_COLUMN = 150;
const CARD = { gap: 10, padding: 12, value: { size: 19, leading: 25 } };

export async function assemblyPdf(input: AssemblyPdfInput): Promise<Uint8Array> {
  const { brand } = input;
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${input.title} · ${brand.name}`, { showInWindowTitleBar: true });
  pdf.setLanguage("es-CL");
  pdf.setCreator(brand.name);
  const fonts = await embedPdfFonts(pdf, input.fonts);
  const palette = pdfPalette(brand.colors);
  const assets = { fonts, palette, brand };
  const mark = brand.mark && (await pdf.embedPng(brand.mark.primary));
  const lines = (text: string, font: keyof PdfFonts, size: number, width: number) =>
    wrap(fonts[font], printable(fonts[font], text), size, width);

  await drawCover(pdf, pdf.addPage([PDF_PAGE.width, PDF_PAGE.height]), assets, {
    title: input.title,
    subtitle: input.subtitle,
    footer: `${brand.fullName}  ·  ${input.dataUntil}`,
  });

  let page: PDFPage;
  let y = PDF_TOP;
  const newPage = () => {
    page = pdf.addPage([PDF_PAGE.width, PDF_PAGE.height]);
    drawPageHeader(page, assets, mark);
    y = PDF_TOP;
  };
  newPage();

  const heading = (text: string) => {
    drawLines(page, lines(text, "bold", 20, PDF_WIDTH).slice(0, 1), {
      x: PDF_MARGIN,
      y,
      size: 20,
      leading: 28,
      font: fonts.bold,
      color: palette.primary,
    });
    y -= 28;
  };

  const drawChanges = () => {
    const items = input.changes.map((text) => lines(text, "regular", TEXT.size, PDF_WIDTH - 44));
    const height = items.reduce((sum, item) => sum + item.length * TEXT.leading + 5, 19);
    heading("Lo que cambió");
    y -= 6;
    roundedBox(page, { x: PDF_MARGIN, y: y - height, width: PDF_WIDTH, height }, 12, { color: palette.mint });
    let top = y - 12;
    for (const item of items) {
      page.drawCircle({ x: PDF_MARGIN + 18, y: top - TEXT.leading / 2, size: 2.6, color: palette.primary });
      drawLines(page, item, { x: PDF_MARGIN + 30, y: top, ...TEXT, font: fonts.regular, color: palette.ink });
      top -= item.length * TEXT.leading + 5;
    }
    y -= height + 28;
  };

  type Section = AssemblyPdfInput["sections"][number];

  /** Las tarjetas de una fila miden lo mismo; con 2 o 4 van de a dos, si no, de a tres. */
  const statRows = (stats: Section["stats"]) => {
    const perRow = stats.length === 2 || stats.length === 4 ? 2 : Math.min(3, stats.length);
    const width = (PDF_WIDTH - CARD.gap * (perRow - 1)) / perRow;
    const inner = width - CARD.padding * 2;
    const cards = stats.map(({ label, value, detail }) => ({
      value: lines(value, "bold", CARD.value.size, inner),
      label: lines(label, "semibold", SMALL.size, inner),
      detail: detail ? lines(detail, "regular", SMALL.size, inner) : [],
    }));
    return Array.from({ length: Math.ceil(cards.length / (perRow || 1)) }, (_, row) => {
      const items = cards.slice(row * perRow, (row + 1) * perRow);
      const heights = items.map(
        (card) =>
          card.value.length * CARD.value.leading +
          (card.label.length + card.detail.length) * SMALL.leading +
          CARD.padding * 2 -
          4,
      );
      return { items, width, height: Math.max(...heights) };
    });
  };

  const drawStats = (rows: ReturnType<typeof statRows>) => {
    for (const { items, width, height } of rows) {
      items.forEach((card, index) => {
        const box = { x: PDF_MARGIN + index * (width + CARD.gap), y: y - height, width, height };
        roundedBox(page, box, 10, { color: palette.mint });
        const x = box.x + CARD.padding;
        let top = y - CARD.padding + 2;
        drawLines(page, card.value, { x, y: top, ...CARD.value, font: fonts.bold, color: palette.primary });
        top -= card.value.length * CARD.value.leading;
        drawLines(page, card.label, { x, y: top, ...SMALL, font: fonts.semibold, color: palette.ink });
        top -= card.label.length * SMALL.leading;
        drawLines(page, card.detail, { x, y: top, ...SMALL, font: fonts.regular, color: palette.muted });
      });
      y -= height + CARD.gap;
    }
  };

  const columnTitles = ({ columns }: Section) => {
    const width = (PDF_WIDTH - MONTH_COLUMN) / columns.length;
    return { width, titles: columns.map(({ title }) => lines(title, "semibold", SMALL.size, width - 14)) };
  };
  const headHeight = (titles: string[][]) => Math.max(...titles.map((item) => item.length), 1) * SMALL.leading + 10;

  const drawTable = (section: Section) => {
    const { width, titles } = columnTitles(section);
    const right = (index: number) => PDF_MARGIN + MONTH_COLUMN + width * (index + 1) - 10;
    const height = headHeight(titles);
    roundedBox(page, { x: PDF_MARGIN, y: y - height, width: PDF_WIDTH, height }, 8, { color: palette.primary });
    const head = { ...SMALL, font: fonts.semibold, color: palette.white };
    const centered = (count: number) => y - (height - count * SMALL.leading) / 2;
    drawLines(page, ["Mes"], { x: PDF_MARGIN + 10, y: centered(1), ...head });
    titles.forEach((title, index) =>
      drawLines(page, title, { x: right(index), y: centered(title.length), ...head, right: true }),
    );
    y -= height;
    input.months.forEach((month, row) => {
      const current = row === input.months.length - 1;
      const cell = { y, size: 11, leading: ROW, color: palette.ink };
      const font = current ? fonts.semibold : fonts.regular;
      const name = printable(font, month.charAt(0).toUpperCase() + month.slice(1));
      drawLines(page, [name], { ...cell, x: PDF_MARGIN + 10, font });
      if (current) {
        const x = PDF_MARGIN + 14 + font.widthOfTextAtSize(name, 11);
        drawLines(page, ["(en curso)"], { ...cell, x, size: 9.5, font: fonts.regular, color: palette.muted });
      }
      section.columns.forEach(({ values }, index) =>
        drawLines(page, [printable(font, values[row])], { ...cell, x: right(index), font, right: true }),
      );
      y -= ROW;
      page.drawLine({ start: { x: PDF_MARGIN, y }, end: { x: RIGHT, y }, thickness: 0.6, color: palette.rule });
    });
  };

  if (input.changes.length) drawChanges();
  if (input.sections.length === 0) {
    drawLines(page!, ["Aún no hay movimiento en estos meses."], {
      x: PDF_MARGIN,
      y,
      ...TEXT,
      font: fonts.regular,
      color: palette.muted,
    });
  }
  for (const section of input.sections) {
    const description = lines(section.description, "regular", TEXT.size, PDF_WIDTH);
    const stats = statRows(section.stats);
    const height =
      28 +
      description.length * TEXT.leading +
      10 +
      stats.reduce((sum, row) => sum + row.height + CARD.gap, 0) +
      (section.columns.length ? 6 + headHeight(columnTitles(section).titles) + ROW * input.months.length : 0);
    // * Un área nunca se parte entre dos páginas: su tabla se lee de una vez.
    if (y < PDF_TOP && y - height < PDF_BOTTOM) newPage();
    heading(section.title);
    drawLines(page!, description, { x: PDF_MARGIN, y, ...TEXT, font: fonts.regular, color: palette.muted });
    y -= description.length * TEXT.leading + 10;
    drawStats(stats);
    if (section.columns.length) {
      y -= 6;
      drawTable(section);
    }
    y -= 32;
  }

  finishPages(pdf, assets, input.copyright);
  return pdf.save();
}
