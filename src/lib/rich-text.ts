/**
 * Formato de texto como en WhatsApp: *negrita*, _cursiva_ y ~tachado~. También **negrita**, que es
 * lo que escribe quien copia de otro lado (Markdown, ChatGPT).
 *
 * * Como en WhatsApp, la marca va pegada al texto ("*hola*", no "* hola *"), no cruza líneas y no
 * * cuenta dentro de una palabra: "archivo_final_v2" o un correo con guion bajo quedan tal cual.
 * ! Devuelve trozos de texto, nunca HTML: el componente los pinta como elementos de React.
 */

export type RichSegment = { text: string; bold?: boolean; italic?: boolean; strike?: boolean };

type Style = Omit<RichSegment, "text">;

const MARKS = { "**": "bold", "*": "bold", _: "italic", "~": "strike" } as const;
const PATTERN = /(?<![\p{L}\p{N}*_~])(\*\*|\*|_|~)(?=\S)([^\n]*?\S)\1(?![\p{L}\p{N}*_~])/gu;

export function parseRichText(text: string, style: Style = {}): RichSegment[] {
  const segments: RichSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(PATTERN)) {
    const [whole, mark, inner] = match;
    if (match.index > last) segments.push({ ...style, text: text.slice(last, match.index) });
    // * Se permite combinar: *_negrita y cursiva_*.
    segments.push(...parseRichText(inner, { ...style, [MARKS[mark as keyof typeof MARKS]]: true }));
    last = match.index + whole.length;
  }
  if (last < text.length) segments.push({ ...style, text: text.slice(last) });
  return segments;
}

/** El texto sin las marcas, para extractos y lectores que no muestran el formato. */
export function stripRichText(text: string): string {
  return parseRichText(text)
    .map((segment) => segment.text)
    .join("");
}
