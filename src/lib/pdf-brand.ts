import fontkit from "@pdf-lib/fontkit";
import {
  appendBezierCurve,
  clip,
  closePath,
  degrees,
  endPath,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  type PDFDocument,
  type PDFFont,
  type PDFImage,
  PDFName,
  type PDFPage,
  PDFString,
  type RGB,
} from "pdf-lib";
import { wrap } from "@/lib/pdf-text";

/**
 * * La imagen de los documentos que entrega la app (las guías de uso y el resumen para la asamblea): fuente, colores, portada, encabezado, pie
 * * y marcos de las capturas. Todo sale de la config del condominio, así sirve en cualquier comunidad.
 * * El certificado de residencia tiene su propio diseño y no usa este archivo.
 */

/** A4 en puntos. */
export const PDF_PAGE = { width: 595.28, height: 841.89 };
export const PDF_MARGIN = 48;
export const PDF_WIDTH = PDF_PAGE.width - PDF_MARGIN * 2;
/** Desde dónde parte el contenido, bajo el encabezado, y hasta dónde baja, sobre el pie. */
export const PDF_TOP = PDF_PAGE.height - 92;
export const PDF_BOTTOM = 70;

/** Archivos que se leen del disco: van junto a la función en Vercel (`outputFileTracingIncludes`). */
export const PDF_FONT_DIR = "src/assets/fuentes-pdf";
export const PDF_FONT_FILES = {
  regular: "Figtree-Regular.ttf",
  semibold: "Figtree-SemiBold.ttf",
  bold: "Figtree-Bold.ttf",
};

export type PdfFontFiles = Record<keyof typeof PDF_FONT_FILES, Uint8Array>;
export type PdfFonts = Record<keyof typeof PDF_FONT_FILES, PDFFont>;

export type PdfBrand = {
  /** Ej: "Santa Herminia IV", en el encabezado de cada página. */
  name: string;
  /** Ej: "Condominio Santa Herminia IV", en la portada. */
  fullName: string;
  colors: { primary: string; success: string; background: string; foreground: string; muted: string };
  /** Símbolo en PNG con transparencia: en el color principal (encabezado) y claro (sobre el color principal). */
  mark: { primary: Uint8Array; light: Uint8Array } | null;
  /** Logo completo, claro y con transparencia, para la portada. Sin él, van el símbolo y el nombre. */
  cover: Uint8Array | null;
};

type Rgb3 = [number, number, number];
const parse = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb3;
/** Mezcla dos colores: `amount` es cuánto queda del primero. */
const blend = (a: Rgb3, b: Rgb3, amount: number) => a.map((v, i) => v * amount + b[i] * (1 - amount)) as Rgb3;

/** La paleta del papel: el menta es el color principal acercado al verde y aclarado, para fondos con texto encima. */
export function pdfPalette({ primary, success, background, foreground, muted }: PdfBrand["colors"]) {
  const main = parse(primary);
  const paper = parse(background);
  const green = blend(main, parse(success), 0.5);
  return {
    primary: rgb(...main),
    paper: rgb(...paper),
    ink: rgb(...parse(foreground)),
    muted: rgb(...parse(muted)),
    white: rgb(1, 1, 1),
    /** El marco del celular dibujado: no depende de la marca. */
    black: rgb(0.04, 0.04, 0.05),
    metal: rgb(0.45, 0.46, 0.48),
    mint: rgb(...blend(green, paper, 0.16)),
    mintStrong: rgb(...blend(green, paper, 0.3)),
    rule: rgb(...blend(main, paper, 0.22)),
    waveBack: rgb(...blend(blend(green, [1, 1, 1], 0.6), main, 0.45)),
    waveFront: rgb(...blend(blend(green, [1, 1, 1], 0.6), main, 0.85)),
  };
}
export type PdfPalette = ReturnType<typeof pdfPalette>;

/**
 * ! Sin `rvrn` (variantes por grosor): cambia el "$" de las letras gruesas por otro dibujo cuyo ancho pdf-lib no
 * ! guarda en el archivo, y los montos salían con un hueco y corridos.
 */
export async function embedPdfFonts(pdf: PDFDocument, files: PdfFontFiles): Promise<PdfFonts> {
  pdf.registerFontkit(fontkit);
  const [regular, semibold, bold] = await Promise.all(
    [files.regular, files.semibold, files.bold].map((file) => pdf.embedFont(file, { features: { rvrn: false } })),
  );
  return { regular, semibold, bold };
}

/**
 * Quita lo que la fuente no dibuja (ej: un emoji en el nombre de un módulo).
 * ! Una fuente incrustada no falla con esos caracteres, como las estándar: escribe un cuadro vacío.
 */
export function printable(font: PDFFont, text: string): string {
  const known = new Set(font.getCharacterSet());
  return Array.from(text.normalize("NFC"), (char) => (known.has(char.codePointAt(0)!) ? char : "")).join("");
}

/** Rectángulo de esquinas redondeadas; `y` es su borde inferior, como en el resto de pdf-lib. */
export type Box = { x: number; y: number; width: number; height: number };

const CURVE = 0.5523;

export function roundedBox(
  page: PDFPage,
  { x, y, width, height }: Box,
  radius: number,
  style: { color?: RGB; borderColor?: RGB; borderWidth?: number },
) {
  const r = Math.min(radius, width / 2, height / 2);
  const k = r * (1 - CURVE);
  const path = [
    `M ${r} 0 L ${width - r} 0 C ${width - k} 0 ${width} ${k} ${width} ${r}`,
    `L ${width} ${height - r} C ${width} ${height - k} ${width - k} ${height} ${width - r} ${height}`,
    `L ${r} ${height} C ${k} ${height} 0 ${height - k} 0 ${height - r}`,
    `L 0 ${r} C 0 ${k} ${k} 0 ${r} 0 Z`,
  ].join(" ");
  page.drawSvgPath(path, { x, y: y + height, ...style });
}

/** Dibuja dentro de un rectángulo redondeado: lo que se sale de él no se ve. */
export function clipped(page: PDFPage, { x, y, width, height }: Box, radius: number, draw: () => void) {
  const k = radius * (1 - CURVE);
  const [right, top] = [x + width, y + height];
  page.pushOperators(
    pushGraphicsState(),
    moveTo(x + radius, y),
    lineTo(right - radius, y),
    appendBezierCurve(right - k, y, right, y + k, right, y + radius),
    lineTo(right, top - radius),
    appendBezierCurve(right, top - k, right - k, top, right - radius, top),
    lineTo(x + radius, top),
    appendBezierCurve(x + k, top, x, top - k, x, top - radius),
    lineTo(x, y + radius),
    appendBezierCurve(x, y + k, x + k, y, x + radius, y),
    closePath(),
    clip(),
    endPath(),
  );
  draw();
  page.pushOperators(popGraphicsState());
}

/**
 * * El celular de las capturas, con la forma de un iPhone actual: borde fino, isla superior, barra de estado, botones
 * * laterales y barra de inicio. Es un dibujo propio, sin logos. Medidas en puntos.
 */
const PHONE = { bezel: 5, radius: 25, status: 23, home: 11 };
/** Alto de un celular con su marco, para un ancho total y una captura de cierta proporción (alto / ancho). */
export const phoneHeight = (width: number, ratio: number) =>
  (width - PHONE.bezel * 2) * ratio + PHONE.bezel * 2 + PHONE.status + PHONE.home;

/**
 * Un celular; `draw` pinta su pantalla. Recibe la pantalla entera y el espacio de la app, entre la barra de estado y
 * la de inicio (una captura del navegador no las trae).
 */
export function drawPhone(
  page: PDFPage,
  box: Box,
  { palette, font }: { palette: PdfPalette; font: PDFFont },
  draw: (areas: { screen: Box; app: Box }) => void,
) {
  const top = box.y + box.height;
  // * Los botones asoman apenas del marco: acción y volumen a la izquierda, encendido a la derecha.
  for (const [offset, height] of [
    [62, 12],
    [84, 22],
    [112, 22],
  ]) {
    roundedBox(page, { x: box.x - 1.5, y: top - offset - height, width: 4, height }, 1.2, { color: palette.metal });
  }
  roundedBox(page, { x: box.x + box.width - 2.5, y: top - 128, width: 4, height: 36 }, 1.2, { color: palette.metal });
  roundedBox(page, box, PHONE.radius, { color: palette.metal });
  const body = { x: box.x + 1.2, y: box.y + 1.2, width: box.width - 2.4, height: box.height - 2.4 };
  roundedBox(page, body, PHONE.radius - 1.2, { color: palette.black });

  const screen = {
    x: box.x + PHONE.bezel,
    y: box.y + PHONE.bezel,
    width: box.width - PHONE.bezel * 2,
    height: box.height - PHONE.bezel * 2,
  };
  const app = { ...screen, y: screen.y + PHONE.home, height: screen.height - PHONE.status - PHONE.home };
  clipped(page, screen, PHONE.radius - PHONE.bezel, () => {
    page.drawRectangle({ ...screen, color: palette.paper });
    draw({ screen, app });
  });

  const middle = screen.y + screen.height - 13;
  const center = screen.x + screen.width / 2;
  roundedBox(page, { x: center - 21, y: middle - 6, width: 42, height: 12 }, 6, { color: palette.black });
  page.drawText("9:41", { x: screen.x + 20, y: middle - 3, size: 8, font, color: palette.black });
  // * Señal y batería.
  const right = screen.x + screen.width - 18;
  for (const bar of [0, 1, 2, 3]) {
    page.drawRectangle({
      x: right - 26 + bar * 2.6,
      y: middle - 3,
      width: 1.8,
      height: 2 + bar * 1.4,
      color: palette.black,
    });
  }
  roundedBox(page, { x: right - 13, y: middle - 3.2, width: 12.5, height: 6.4 }, 1.9, {
    borderColor: palette.black,
    borderWidth: 0.6,
  });
  roundedBox(page, { x: right - 11.8, y: middle - 2, width: 10.1, height: 4 }, 1, { color: palette.black });
  page.drawRectangle({ x: right + 0.3, y: middle - 1.1, width: 0.9, height: 2.2, color: palette.black });
  roundedBox(page, { x: center - 25, y: screen.y + 4, width: 50, height: 2.4 }, 1.2, { color: palette.black });
}

const WINDOW_BAR = 16;
export const windowHeight = (width: number, ratio: number) => width * ratio + WINDOW_BAR;

/** Una ventana de computador con la captura. */
export function drawWindow(page: PDFPage, box: Box, palette: PdfPalette, image: PDFImage) {
  clipped(page, box, 8, () => {
    page.drawRectangle({ ...box, color: palette.primary });
    page.drawImage(image, { ...box, height: box.height - WINDOW_BAR });
  });
  for (const dot of [0, 1, 2]) {
    page.drawCircle({
      x: box.x + 13 + dot * 10,
      y: box.y + box.height - WINDOW_BAR / 2,
      size: 2.6,
      color: palette.mintStrong,
    });
  }
  roundedBox(page, box, 8, { borderColor: palette.primary, borderWidth: 1 });
}

/** Un número o una letra al centro de un círculo; `y` es el centro. */
export function numberCircle(
  page: PDFPage,
  text: string,
  { x, y, radius, font, fill, color }: { x: number; y: number; radius: number; font: PDFFont; fill: RGB; color: RGB },
) {
  const size = radius * (text.length > 1 ? 1.05 : 1.2);
  page.drawCircle({ x, y, size: radius, color: fill });
  page.drawText(text, { x: x - font.widthOfTextAtSize(text, size) / 2, y: y - size * 0.35, size, font, color });
}

/** Una rama en la esquina inferior derecha, detrás del contenido. */
export function drawBranch(page: PDFPage, palette: PdfPalette) {
  const leaf = "M 0 0 C 30 -22 34 -70 0 -112 C -34 -70 -30 -22 0 0 Z";
  // * Corrida hacia el borde: los números del contenido quedan casi siempre fuera de las hojas.
  const shift = 48;
  const leaves = [
    { x: 588, y: 262, angle: 14, scale: 0.72 },
    { x: 566, y: 214, angle: 58, scale: 0.55 },
    { x: 590, y: 196, angle: -28, scale: 0.7 },
    { x: 548, y: 158, angle: 66, scale: 0.6 },
    { x: 574, y: 132, angle: -22, scale: 0.8 },
    { x: 524, y: 98, angle: 74, scale: 0.7 },
  ];
  page.drawSvgPath("M 0 0 C 34 -46 66 -120 78 -196", {
    x: 508 + shift,
    y: 74,
    borderColor: palette.mint,
    borderWidth: 2.5,
  });
  for (const { x, y, angle, scale } of leaves) {
    page.drawSvgPath(leaf, { x: x + shift, y, scale, rotate: degrees(angle), color: palette.mint });
  }
}

/** Líneas de largo parecido, para un título al centro: que la última no quede con una sola palabra. */
export function balanced(font: PDFFont, text: string, size: number, maxWidth: number): string[] {
  const clean = printable(font, text);
  let lines = wrap(font, clean, size, maxWidth);
  for (let width = maxWidth - 5; width > maxWidth / 3; width -= 5) {
    const next = wrap(font, clean, size, width);
    const overflow = next.some((line) => font.widthOfTextAtSize(line, size) > width);
    if (next.length > lines.length || overflow) break;
    lines = next;
  }
  return lines;
}

type Assets = { fonts: PdfFonts; palette: PdfPalette; brand: PdfBrand };

/** La portada: el logo sobre el color principal, el título, una bajada y quién la entrega y cuándo. */
export async function drawCover(
  pdf: PDFDocument,
  page: PDFPage,
  { fonts, palette, brand }: Assets,
  { title, subtitle, footer }: { title: string; subtitle: string; footer: string },
) {
  const { width, height } = PDF_PAGE;
  page.drawRectangle({ x: 0, y: 0, width, height, color: palette.primary });
  page.drawSvgPath("M 0 0 C 150 14 300 70 430 128 L 0 128 Z", { x: 0, y: 128, color: palette.waveBack });
  page.drawSvgPath(`M ${width} 0 C 470 62 330 118 150 150 L ${width} 150 Z`, {
    x: 0,
    y: 150,
    color: palette.waveFront,
  });
  page.drawRectangle({
    x: 22,
    y: 22,
    width: width - 44,
    height: height - 44,
    borderColor: palette.paper,
    borderWidth: 1.2,
  });

  const centered = (text: string, y: number, size: number, font: PDFFont) => {
    const line = printable(font, text);
    page.drawText(line, { x: (width - font.widthOfTextAtSize(line, size)) / 2, y, size, font, color: palette.paper });
  };
  const image = (image: PDFImage, maxWidth: number, maxHeight: number, top: number) => {
    const size = image.scaleToFit(maxWidth, maxHeight);
    page.drawImage(image, { ...size, x: (width - size.width) / 2, y: top - size.height });
  };

  if (brand.cover) image(await pdf.embedPng(brand.cover), 400, 270, height - 100);
  else {
    if (brand.mark) image(await pdf.embedPng(brand.mark.light), 150, 150, height - 110);
    balanced(fonts.semibold, brand.fullName, 26, 420).forEach((line, i) =>
      centered(line, height - 310 - i * 32, 26, fonts.semibold),
    );
  }

  let y = 400;
  for (const line of balanced(fonts.bold, title, 42, 440)) {
    centered(line, y, 42, fonts.bold);
    y -= 50;
  }
  y -= 4;
  for (const line of balanced(fonts.regular, subtitle, 17, 340)) {
    centered(line, y, 17, fonts.regular);
    y -= 25;
  }
  y -= 10;
  page.drawLine({ start: { x: 170, y }, end: { x: width - 170, y }, thickness: 0.8, color: palette.paper });
  centered(footer, y - 30, 12.5, fonts.regular);
}

/** El fondo y el encabezado de una página interior: el símbolo, el nombre y una línea. */
export function drawPageHeader(page: PDFPage, { fonts, palette, brand }: Assets, mark: PDFImage | null) {
  page.drawRectangle({ x: 0, y: 0, ...PDF_PAGE, color: palette.paper });
  const y = PDF_PAGE.height - 58;
  const x = PDF_MARGIN + (mark ? 44 : 0);
  if (mark) {
    const size = mark.scaleToFit(36, 36);
    page.drawImage(mark, { ...size, x: PDF_MARGIN, y: y - 2 });
  }
  page.drawText(printable(fonts.semibold, brand.name), {
    x,
    y: y + 8,
    size: 11,
    font: fonts.semibold,
    color: palette.primary,
  });
  page.drawLine({
    start: { x, y },
    end: { x: PDF_PAGE.width - PDF_MARGIN, y },
    thickness: 1,
    color: palette.primary,
  });
}

/** El pie: de quién es el documento y el número de página. */
function drawPageFooter(
  page: PDFPage,
  { fonts, palette }: Pick<Assets, "fonts" | "palette">,
  { left, right }: { left: string; right: string },
) {
  const style = { y: 34, size: 10, font: fonts.regular, color: palette.muted };
  page.drawLine({
    start: { x: PDF_MARGIN, y: 52 },
    end: { x: PDF_PAGE.width - PDF_MARGIN, y: 52 },
    thickness: 0.8,
    color: palette.rule,
  });
  page.drawText(printable(fonts.regular, left), { ...style, x: PDF_MARGIN });
  page.drawText(right, {
    ...style,
    x: PDF_PAGE.width - PDF_MARGIN - fonts.regular.widthOfTextAtSize(right, style.size),
  });
}

/** Cuánto sube la letra dentro de su renglón para quedar al centro (las mayúsculas miden 0,7 del tamaño). */
export const lift = (leading: number, size: number) => (leading - size * 0.7) / 2;

/** Escribe renglones ya cortados desde `y` hacia abajo; `right` los alinea al borde derecho en vez de a `x`. */
export function drawLines(
  page: PDFPage,
  lines: string[],
  style: { x: number; y: number; size: number; leading: number; font: PDFFont; color: RGB; right?: boolean },
) {
  const { x, y, size, leading, font, color, right } = style;
  lines.forEach((line, index) => {
    const start = right ? x - font.widthOfTextAtSize(line, size) : x;
    page.drawText(line, { x: start, y: y - leading * (index + 1) + lift(leading, size), size, font, color });
  });
}

/** Al terminar: el pie de cada página y los mismos números en el lector de PDF. La portada no se cuenta. */
export function finishPages(pdf: PDFDocument, assets: Pick<Assets, "fonts" | "palette">, copyright: string) {
  const pages = pdf.getPages().slice(1);
  for (const [position, page] of pages.entries()) {
    drawPageFooter(page, assets, { left: copyright, right: `Página ${position + 1} de ${pages.length}` });
  }
  pdf.catalog.set(
    PDFName.of("PageLabels"),
    pdf.context.obj({ Nums: [0, { P: PDFString.of("Portada") }, 1, { S: "D" }] }),
  );
}
