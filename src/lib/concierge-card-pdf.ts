import { PDFDocument, type PDFImage } from "pdf-lib";
import {
  clipped,
  drawLines,
  embedPdfFonts,
  PDF_MARGIN,
  PDF_PAGE,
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
 * * Ficha de identificación de un conserje en PDF (una hoja A4): los logos, una tarjeta con su foto y su nombre, y
 * * tablas de datos. La misma hoja sirve para los vecinos y para la administración; quien la arma decide qué lleva.
 * ! El RUN (`run`) nunca va en la de los vecinos: con él, el nombre y la foto se puede suplantar a alguien.
 */
export type ConciergeCardPdfInput = {
  title: string;
  /** "Personal de conserjería". */
  subtitle: string;
  name: string;
  /** Solo en la de la administración. */
  run?: string;
  /** "Conserje" o "Conserje de reemplazo". */
  role: string;
  /** En JPEG (pdf-lib no lee WebP). Sin foto, la inicial del nombre. */
  photo: Uint8Array | null;
  /** Una tabla sin filas no se dibuja. */
  tables: { title: string; rows: { label: string; value: string }[] }[];
  /** El logo de la administración, en PNG. */
  companyLogo: Uint8Array | null;
  brand: PdfBrand;
  fonts: PdfFontFiles;
  footer: { left: string; right: string };
};

const RIGHT = PDF_PAGE.width - PDF_MARGIN;
const LOGO = { width: 96, height: 62 };
const CARD = { height: 190, padding: 16 };
const PHOTO = { width: 120, height: CARD.height - CARD.padding * 2 };
const TEXT = { size: 11, leading: 15 };
const ROW = 23;
const LABEL_COLUMN = 168;

/** Un cargador de la ficha por cada dato opcional: un logo dañado no impide entregarla. */
const optionalPng = (pdf: PDFDocument, file: Uint8Array | null | undefined): Promise<PDFImage | null> =>
  file ? pdf.embedPng(file).catch(() => null) : Promise.resolve(null);

export async function conciergeCardPdf(input: ConciergeCardPdfInput): Promise<Uint8Array> {
  const { brand } = input;
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${input.title}: ${input.name} · ${brand.name}`, { showInWindowTitleBar: true });
  pdf.setLanguage("es-CL");
  pdf.setCreator(brand.name);
  const fonts = await embedPdfFonts(pdf, input.fonts);
  const palette = pdfPalette(brand.colors);
  const page = pdf.addPage([PDF_PAGE.width, PDF_PAGE.height]);
  page.drawRectangle({ x: 0, y: 0, ...PDF_PAGE, color: palette.white });
  page.drawRectangle({ x: 0, y: PDF_PAGE.height - 8, width: PDF_PAGE.width, height: 8, color: palette.primary });

  let y = PDF_PAGE.height - 24;
  const rule = (at: number) =>
    page.drawLine({ start: { x: PDF_MARGIN, y: at }, end: { x: RIGHT, y: at }, thickness: 0.8, color: palette.rule });
  const lines = (font: keyof PdfFonts, text: string, size: number, width: number) =>
    wrap(fonts[font], printable(fonts[font], text), size, width);
  type Style = { x: number; size: number; leading: number; color?: typeof palette.ink };
  /** Escribe bajo `top` y devuelve hasta dónde llegó. */
  const write = (font: keyof PdfFonts, text: string[], top: number, { color = palette.ink, ...style }: Style) => {
    drawLines(page, text, { ...style, y: top, font: fonts[font], color });
    return top - text.length * style.leading;
  };

  // * Los logos: el del condominio, claro, sobre su color; el de la administración, a la derecha.
  const [cover, mark, company] = await Promise.all([
    optionalPng(pdf, brand.cover),
    optionalPng(pdf, brand.mark?.primary),
    optionalPng(pdf, input.companyLogo),
  ]);
  if (cover) {
    const box = { x: PDF_MARGIN, y: y - LOGO.height, ...LOGO };
    roundedBox(page, box, 9, { color: palette.primary });
    const size = cover.scaleToFit(LOGO.width - 12, LOGO.height - 10);
    page.drawImage(cover, {
      ...size,
      x: box.x + (box.width - size.width) / 2,
      y: box.y + (box.height - size.height) / 2,
    });
  } else {
    const size = mark?.scaleToFit(44, 44);
    if (mark && size) page.drawImage(mark, { ...size, x: PDF_MARGIN, y: y - (LOGO.height + size.height) / 2 });
    write("semibold", lines("semibold", brand.fullName, 13, 230), y - 20, {
      x: PDF_MARGIN + (size ? size.width + 10 : 0),
      size: 13,
      leading: 18,
      color: palette.primary,
    });
  }
  if (company) {
    const size = company.scaleToFit(130, LOGO.height);
    page.drawImage(company, { ...size, x: RIGHT - size.width, y: y - (LOGO.height + size.height) / 2 });
  }
  y -= LOGO.height + 10;
  rule(y);

  y = write("bold", lines("bold", input.title.toLocaleUpperCase("es-CL"), 22, PDF_WIDTH).slice(0, 1), y - 10, {
    x: PDF_MARGIN,
    size: 22,
    leading: 30,
    color: palette.primary,
  });
  y = write("regular", lines("regular", `${input.subtitle} | ${brand.fullName}`, 11.5, PDF_WIDTH).slice(0, 1), y, {
    x: PDF_MARGIN,
    size: 11.5,
    leading: 17,
    color: palette.muted,
  });
  y -= 12;

  // * La tarjeta: la foto a la izquierda y quién es a la derecha, al centro de la altura.
  const card = { x: PDF_MARGIN, y: y - CARD.height, width: PDF_WIDTH, height: CARD.height };
  roundedBox(page, card, 9, { color: palette.mint, borderColor: palette.rule, borderWidth: 1 });
  const frame = { x: card.x + CARD.padding + 6, y: card.y + CARD.padding, ...PHOTO };
  if (input.photo) {
    const image = await pdf.embedJpg(input.photo);
    // * Llena el marco y recorta lo que sobra, centrada.
    const scale = Math.max(frame.width / image.width, frame.height / image.height);
    const [width, height] = [image.width * scale, image.height * scale];
    clipped(page, frame, 4, () =>
      page.drawImage(image, {
        x: frame.x - (width - frame.width) / 2,
        y: frame.y - (height - frame.height) / 2,
        width,
        height,
      }),
    );
  } else {
    roundedBox(page, frame, 4, { color: palette.mintStrong });
    const initial = printable(fonts.bold, input.name.charAt(0));
    page.drawText(initial, {
      x: frame.x + (frame.width - fonts.bold.widthOfTextAtSize(initial, 64)) / 2,
      y: frame.y + frame.height / 2 - 22,
      size: 64,
      font: fonts.bold,
      color: palette.primary,
    });
  }
  const x = frame.x + frame.width + 26;
  const space = RIGHT - x - CARD.padding;
  const name = lines("bold", input.name, 21, space).slice(0, 3);
  const height = name.length * 26 + (input.run ? 46 : 0) + 10 + 18;
  let top = y - (CARD.height - height) / 2;
  top = write("bold", name, top, { x, size: 21, leading: 26, color: palette.primary });
  if (input.run) {
    top = write("semibold", ["R.U.N."], top - 8, { x, size: 9.5, leading: 14, color: palette.muted });
    top = write("bold", [input.run], top, { x, size: 17, leading: 24 });
  }
  write("regular", lines("regular", input.role, 13, space).slice(0, 1), top - 10, {
    x,
    size: 13,
    leading: 18,
    color: palette.primary,
  });
  y -= CARD.height + 18;

  for (const { title, rows } of input.tables) {
    if (rows.length === 0) continue;
    roundedBox(page, { x: PDF_MARGIN, y: y - 26, width: PDF_WIDTH, height: 26 }, 5, { color: palette.primary });
    const heading = printable(fonts.semibold, title.toLocaleUpperCase("es-CL"));
    y = write("semibold", [heading], y, { x: PDF_MARGIN + 12, size: 11, leading: 26, color: palette.white });
    rows.forEach(({ label, value }, index) => {
      const text = lines("regular", value, TEXT.size, PDF_WIDTH - LABEL_COLUMN - 12);
      const rowHeight = ROW + (text.length - 1) * TEXT.leading;
      const inset = y - (ROW - TEXT.leading) / 2;
      if (index % 2 === 0)
        page.drawRectangle({
          x: PDF_MARGIN,
          y: y - rowHeight,
          width: PDF_WIDTH,
          height: rowHeight,
          color: palette.mint,
        });
      write("semibold", [printable(fonts.semibold, label)], inset, {
        ...TEXT,
        x: PDF_MARGIN + 12,
        color: palette.muted,
      });
      write("regular", text, inset, { ...TEXT, x: PDF_MARGIN + LABEL_COLUMN });
      y -= rowHeight;
    });
    rule(y);
    y -= 15;
  }

  rule(44);
  const small = { size: 9.5, y: 30, font: fonts.regular, color: palette.muted };
  const right = printable(fonts.regular, input.footer.right);
  page.drawText(printable(fonts.regular, input.footer.left), { ...small, x: PDF_MARGIN });
  page.drawText(right, { ...small, x: RIGHT - fonts.regular.widthOfTextAtSize(right, small.size) });
  return pdf.save();
}
