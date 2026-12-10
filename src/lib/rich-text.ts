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

export type MarkKind = "bold" | "italic" | "strike";

/** Texto y selección después de aplicar un formato con la barra. */
export type TextEdit = { text: string; start: number; end: number };

const MARK_OF: Record<MarkKind, string> = { bold: "*", italic: "_", strike: "~" };
const WORD = /[\p{L}\p{N}]/u;

/**
 * * Botón de formato (B, I, S): pone o quita la marca alrededor de lo seleccionado. Sigue las reglas de
 * * `parseRichText` para que el resultado siempre se vea: deja afuera los espacios de los bordes, completa la
 * * palabra si se seleccionó solo una parte y, en varias líneas, marca cada una (la marca no cruza líneas).
 * * Sin selección, deja el par de marcas con el cursor al medio. Si ya tiene la marca, la quita (también
 * * `**negrita**`).
 */
export function toggleMark(text: string, selStart: number, selEnd: number, kind: MarkKind): TextEdit {
  const mark = MARK_OF[kind];
  let start = selStart;
  let end = selEnd;
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;

  if (start === end) {
    // * Tocar de nuevo sin escribir nada quita el par recién puesto.
    if (text[start - 1] === mark && text[start] === mark)
      return { text: text.slice(0, start - 1) + text.slice(start + 1), start: start - 1, end: start - 1 };
    return { text: text.slice(0, start) + mark + mark + text.slice(start), start: start + 1, end: start + 1 };
  }

  const marks = kind === "bold" ? ["**", mark] : [mark];
  for (const m of marks) {
    if (
      text.slice(start - m.length, start) === m &&
      text.slice(end, end + m.length) === m &&
      !text.slice(start, end).includes("\n")
    )
      return {
        text: text.slice(0, start - m.length) + text.slice(start, end) + text.slice(end + m.length),
        start: start - m.length,
        end: end - m.length,
      };
  }

  // * La marca dentro de una palabra no cuenta: se extiende a la palabra completa.
  while (start > 0 && WORD.test(text[start - 1]) && WORD.test(text[start])) start--;
  while (end < text.length && WORD.test(text[end]) && WORD.test(text[end - 1])) end++;

  const lines = text.slice(start, end).split("\n");
  const parts = lines.map((line) => /^(\s*)(.*?)(\s*)$/.exec(line) as RegExpExecArray);
  const content = parts.filter(([, , inner]) => inner.length > 0);
  const wrappedWith = marks.find((m) =>
    content.every(([, , inner]) => inner.length > 2 * m.length && inner.startsWith(m) && inner.endsWith(m)),
  );
  const changed = parts
    .map(([line, before, inner, after]) => {
      if (!inner) return line;
      return wrappedWith
        ? before + inner.slice(wrappedWith.length, -wrappedWith.length) + after
        : before + mark + inner + mark + after;
    })
    .join("\n");
  return { text: text.slice(0, start) + changed + text.slice(end), start, end: start + changed.length };
}
