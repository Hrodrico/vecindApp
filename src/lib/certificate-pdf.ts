import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import type { CertificateDocument, CertificateImage } from "@/types/content";
import type { ResidenceCertificateRules } from "@/types/site";
import {
  certificateDocumentText,
  certificatePersonLine,
  compactBase64,
  displayRut,
  longDate,
} from "@/lib/certificates";
import { qrModules } from "@/lib/qr";

/**
 * * Certificado de residencia en PDF (A4), armado en el servidor con pdf-lib: el texto de la config, la firma que
 * * cargó la administración, el folio, la vigencia y un QR a la verificación pública. Sin servicios externos.
 * ! Las fuentes estándar del PDF solo escriben Latin-1 (WinAnsi): una letra fuera de él se cambia por su base
 * ! ("ł" → "l") para que un nombre poco común no impida emitirlo.
 */

const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = 64;
const BODY = 11.5;
const LEADING = 17;
const INK = rgb(0.1, 0.1, 0.12);
const MUTED = rgb(0.4, 0.4, 0.45);
/** Alto de los logos del encabezado; el de la administración, además, hasta este ancho. */
const LOGO_HEIGHT = 46;
const LOGO_MAX_WIDTH = 150;
/** Aire entre el marco y el texto, a cada lado. */
const FRAME_PADDING = 16;

export type CertificatePdfInput = {
  document: CertificateDocument;
  rules: Pick<ResidenceCertificateRules, "document" | "purposeLine" | "noPurposeLine">;
  /** Dirección completa de la verificación, ej: "https://…/certificado/<código>". */
  verifyUrl: string;
  /** El símbolo del condominio, ya en su color (`communitySymbol()`); sin él, solo su nombre. */
  symbol?: CertificateImage | null;
  locale: string;
  timeZone: string;
};

export async function certificatePdf({ document, rules, verifyUrl, symbol, locale, timeZone }: CertificatePdfInput) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Certificado de residencia, folio ${document.folio}`);
  pdf.setSubject(`${document.unitLabel}, ${document.communityName}`);
  pdf.setCreator(document.communityName);
  pdf.setProducer(document.communityName);
  pdf.setCreationDate(new Date(document.issuedAt));

  const page = pdf.addPage([PAGE.width, PAGE.height]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const width = PAGE.width - MARGIN * 2;
  const write = writer(page);

  /**
   * * Encabezado: a la izquierda el símbolo y el nombre del condominio; a la derecha el logo de la administración
   * * y el folio debajo. Sin logos, el nombre y el folio en la misma línea.
   */
  const top = PAGE.height - MARGIN + 16;
  const withLogos = Boolean(symbol || document.logo);
  const headerBottom = withLogos ? top - LOGO_HEIGHT : top - 10;
  let nameX = MARGIN;
  if (symbol) {
    const image = await pdf.embedPng(compactBase64(symbol.pngBase64));
    const symbolWidth = (symbol.width * LOGO_HEIGHT) / symbol.height;
    page.drawImage(image, { x: MARGIN, y: headerBottom, width: symbolWidth, height: LOGO_HEIGHT });
    nameX += symbolWidth + 10;
  }
  write(document.communityName, {
    x: nameX,
    y: withLogos ? headerBottom + LOGO_HEIGHT / 2 - 4 : headerBottom,
    size: withLogos ? 11 : 10,
    font: bold,
    color: withLogos ? INK : MUTED,
  });
  if (document.logo) {
    const image = await pdf.embedPng(compactBase64(document.logo.pngBase64));
    const scale = Math.min(LOGO_HEIGHT / document.logo.height, LOGO_MAX_WIDTH / document.logo.width);
    const logoWidth = document.logo.width * scale;
    const logoHeight = document.logo.height * scale;
    // * Al pie del encabezado: un logo bajo y ancho queda a la altura del símbolo.
    page.drawImage(image, {
      x: PAGE.width - MARGIN - logoWidth,
      y: headerBottom,
      width: logoWidth,
      height: logoHeight,
    });
  }
  const folio = `Folio N° ${document.folio}`;
  write(folio, {
    x: PAGE.width - MARGIN - bold.widthOfTextAtSize(safe(bold, folio), 10),
    y: document.logo ? headerBottom - 16 : headerBottom,
    size: 10,
    font: bold,
  });

  /**
   * * Marco como el del certificado en papel: los logos y el folio quedan arriba, fuera; adentro, del título al QR.
   * * El texto no se mueve: el marco usa el margen, con `FRAME_PADDING` de aire.
   */
  const frameTop = (document.logo ? headerBottom - 16 : headerBottom) - 18;
  const frameBottom = MARGIN - 8 - FRAME_PADDING;
  page.drawRectangle({
    x: MARGIN - FRAME_PADDING,
    y: frameBottom,
    width: width + FRAME_PADDING * 2,
    height: frameTop - frameBottom,
    borderColor: INK,
    borderWidth: 0.75,
  });

  let y = frameTop - 44;
  const title = "CERTIFICADO DE RESIDENCIA";
  write(title, { x: (PAGE.width - bold.widthOfTextAtSize(title, 18)) / 2, y, size: 18, font: bold });
  y -= 48;

  // * Cuerpo: cada párrafo con su ajuste de línea; las personas, una por línea y con sangría.
  const people = document.people.map(certificatePersonLine).join("\n");
  for (const paragraph of certificateDocumentText(rules, document, locale, timeZone)) {
    const isPeople = paragraph === people;
    for (const line of paragraph.split("\n")) {
      const indent = isPeople ? 24 : 0;
      for (const wrapped of wrap(isPeople ? bold : regular, line, BODY, width - indent)) {
        write(wrapped, { x: MARGIN + indent, y, size: BODY, font: isPeople ? bold : regular });
        y -= LEADING;
      }
    }
    y -= LEADING * 0.6;
  }

  /**
   * * Firma: la imagen sobre la línea, centrada, y debajo quién firma.
   * ! Sin espacios ni saltos de línea: Postgres los agrega cada 76 caracteres y pdf-lib los decodifica como
   * ! bytes de más, con los que la lectura del PNG queda en un ciclo sin fin.
   */
  const signature = await pdf.embedPng(compactBase64(document.signature.pngBase64));
  const scale = Math.min(190 / document.signature.width, 80 / document.signature.height, 1);
  const signatureWidth = document.signature.width * scale;
  const signatureHeight = document.signature.height * scale;
  const center = PAGE.width / 2;
  y = Math.min(y - 24, 330);
  page.drawImage(signature, { x: center - signatureWidth / 2, y, width: signatureWidth, height: signatureHeight });
  y -= 8;
  page.drawLine({ start: { x: center - 110, y }, end: { x: center + 110, y }, thickness: 0.8, color: INK });
  y -= 16;
  const { issuer } = document;
  for (const [text, font] of [
    [issuer.representativeName, bold],
    [`RUT ${displayRut(issuer.representativeRut)}`, regular],
    ["Representante legal", regular],
    [issuer.companyName, regular],
  ] as const) {
    const clean = safe(font, text);
    write(clean, { x: center - font.widthOfTextAtSize(clean, 10.5) / 2, y, size: 10.5, font });
    y -= 14;
  }

  // * Pie: el QR a la izquierda y cómo verificarlo a la derecha.
  const qrSize = 92;
  const qrX = MARGIN;
  const qrY = MARGIN - 8;
  drawQr(page, verifyUrl, qrX, qrY, qrSize);
  const textX = qrX + qrSize + 18;
  const textWidth = PAGE.width - MARGIN - textX;
  let footerY = qrY + qrSize - 10;
  const footer = [
    `Emitido el ${longDate(new Date(document.issuedAt), locale, timeZone)}. Válido hasta el ${longDate(new Date(document.expiresAt), locale, timeZone)}.`,
    "Para verificar que es auténtico, escanea el código QR o abre:",
  ];
  for (const text of footer)
    for (const line of wrap(regular, text, 9, textWidth)) {
      write(line, { x: textX, y: footerY, size: 9, font: regular, color: MUTED });
      footerY -= 12;
    }
  for (const line of wrapUrl(regular, verifyUrl, 8, textWidth)) {
    write(line, { x: textX, y: footerY, size: 8, font: regular, color: MUTED });
    footerY -= 11;
  }

  return pdf.save();
}

/** Escribe texto ya limpio para la fuente. */
function writer(page: PDFPage) {
  return (
    text: string,
    options: { x: number; y: number; size: number; font: PDFFont; color?: ReturnType<typeof rgb> },
  ) => page.drawText(safe(options.font, text), { color: INK, ...options });
}

/** Cambia por su letra base lo que la fuente no escribe (y lo que tampoco así, por "?"). */
function safe(font: PDFFont, text: string): string {
  return Array.from(text, (char) => {
    if (fits(font, char)) return char;
    const base = char.normalize("NFD").replace(/\p{M}/gu, "");
    return base && fits(font, base) ? base : "?";
  }).join("");
}

function fits(font: PDFFont, char: string): boolean {
  try {
    font.encodeText(char);
    return true;
  } catch {
    return false;
  }
}

/** Corta un texto en líneas que caben en el ancho, por palabras. */
export function wrap(font: PDFFont, text: string, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of safe(font, text).split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(next, size) > maxWidth) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Una dirección no tiene espacios: se corta por caracteres. */
function wrapUrl(font: PDFFont, url: string, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const char of url) {
    if (line && font.widthOfTextAtSize(line + char, size) > maxWidth) {
      lines.push(line);
      line = char;
    } else line += char;
  }
  if (line) lines.push(line);
  return lines;
}

/** El QR como cuadros: queda nítido a cualquier tamaño y no necesita una imagen. */
function drawQr(page: PDFPage, text: string, x: number, y: number, size: number) {
  const modules = qrModules(text);
  const cell = size / modules.length;
  modules.forEach((row, rowIndex) =>
    row.forEach((dark, colIndex) => {
      if (!dark) return;
      page.drawRectangle({
        x: x + colIndex * cell,
        y: y + size - (rowIndex + 1) * cell,
        width: cell + 0.05,
        height: cell + 0.05,
        color: INK,
      });
    }),
  );
}
