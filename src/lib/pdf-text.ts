import { rgb, type PDFFont, type PDFPage } from "pdf-lib";

/**
 * * Texto en los PDF que arma la app (el certificado y las guías).
 * ! Las fuentes estándar del PDF solo escriben Latin-1 (WinAnsi): una letra fuera de él se cambia por su base.
 */

export const INK = rgb(0.1, 0.1, 0.12);

/** Escribe texto ya limpio para la fuente. */
export function writer(page: PDFPage) {
  return (
    text: string,
    options: { x: number; y: number; size: number; font: PDFFont; color?: ReturnType<typeof rgb> },
  ) => page.drawText(safe(options.font, text), { color: INK, ...options });
}

/** Cambia por su letra base lo que la fuente no escribe (y lo que tampoco así, por "?"). */
export function safe(font: PDFFont, text: string): string {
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
