/**
 * Formato de texto como en WhatsApp: *negrita*, _cursiva_ y ~tachado~. También **negrita**, que es
 * lo que escribe quien copia de otro lado (Markdown, ChatGPT). Por línea, también como en WhatsApp: viñetas
 * ("- " o "* "), lista numerada ("1. ") y cita ("> "). Las direcciones web (https://…) se pueden tocar.
 *
 * * Como en WhatsApp, la marca va pegada al texto ("*hola*", no "* hola *"), no cruza líneas y no
 * * cuenta dentro de una palabra: "archivo_final_v2" o un correo con guion bajo quedan tal cual.
 * ! Devuelve trozos de texto, nunca HTML: el componente los pinta como elementos de React.
 */

export type RichSegment = { text: string; bold?: boolean; italic?: boolean; strike?: boolean; href?: string };

type Style = Omit<RichSegment, "text" | "href">;

/** Un bloque del texto: párrafos (con sus saltos de línea), una lista o una cita. */
export type RichBlock =
  | { kind: "text"; text: string }
  | { kind: "bullets"; items: string[] }
  | { kind: "numbers"; start: number; items: string[] }
  | { kind: "quote"; text: string };

export type LineKind = "bullets" | "numbers" | "quote";

// * "* " con espacio es una viñeta; "*hola*", sin espacio, sigue siendo negrita.
const BULLET = /^[-*•] +(?=\S)/;
const NUMBER = /^(\d{1,3})[.)] +(?=\S)/;
const QUOTE = /^> ?/;
const LINE_PREFIX: Record<LineKind, RegExp> = { bullets: BULLET, numbers: NUMBER, quote: QUOTE };

function lineKind(line: string, prefixes: Record<LineKind, RegExp> = LINE_PREFIX): LineKind | null {
  if (prefixes.quote.test(line)) return "quote";
  if (prefixes.bullets.test(line)) return "bullets";
  if (prefixes.numbers.test(line)) return "numbers";
  return null;
}

// * Al escribir, una línea con solo la viñeta ("- ") ya es de la lista: aún no tiene texto.
const EDIT_PREFIX: Record<LineKind, RegExp> = { bullets: /^[-*•] +/, numbers: /^\d{1,3}[.)] +/, quote: QUOTE };

/** Separa el texto en párrafos, listas y citas. Las líneas seguidas del mismo tipo forman un solo bloque. */
export function parseRichBlocks(text: string): RichBlock[] {
  const blocks: RichBlock[] = [];
  for (const line of text.split("\n")) {
    const kind = lineKind(line);
    const last = blocks.at(-1);
    if (kind === "bullets" || kind === "numbers") {
      const item = line.replace(LINE_PREFIX[kind], "");
      if (last?.kind === kind) last.items.push(item);
      else if (kind === "bullets") blocks.push({ kind, items: [item] });
      else blocks.push({ kind, start: Number(NUMBER.exec(line)?.[1] ?? 1), items: [item] });
    } else if (kind === "quote") {
      const quoted = line.replace(QUOTE, "");
      if (last?.kind === "quote") last.text += `\n${quoted}`;
      else blocks.push({ kind, text: quoted });
    } else if (last?.kind === "text") last.text += `\n${line}`;
    else blocks.push({ kind: "text", text: line });
  }
  // * Las líneas en blanco que rodean una lista o una cita ya las separa el bloque: no suman otro espacio.
  return blocks
    .map((block) => (block.kind === "text" ? { ...block, text: block.text.replace(/^\n+|\n+$/g, "") } : block))
    .filter((block) => block.kind !== "text" || block.text.length > 0);
}

// * Solo http y https: nunca javascript: ni otro esquema. La puntuación final ("…en https://x.cl.") y un emoji
// * pegado no son parte: una dirección web solo lleva esos caracteres.
const URL = /\bhttps?:\/\/[\w\-.~:/?#[\]@!$&'()*+,;=%]*[\w\-~/#=&%+]/gi;

/** Una línea con su formato y sus enlaces: las marcas no se buscan dentro de una dirección web. */
export function parseInline(text: string): RichSegment[] {
  const segments: RichSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(URL)) {
    if (match.index > last) segments.push(...parseRichText(text.slice(last, match.index)));
    segments.push({ text: match[0], href: match[0] });
    last = match.index + match[0].length;
  }
  if (last < text.length) segments.push(...parseRichText(text.slice(last)));
  return segments;
}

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

/** El texto sin las marcas, para extractos y lectores que no muestran el formato (las viñetas, como "• "). */
export function stripRichText(text: string): string {
  return text
    .split("\n")
    .map((line) =>
      parseRichText(line.replace(QUOTE, "").replace(BULLET, "• "))
        .map((segment) => segment.text)
        .join(""),
    )
    .join("\n");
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

/**
 * * Botón de viñetas, lista numerada o cita: pone o quita el inicio de cada línea que toca la selección (las líneas en
 * * blanco quedan igual). Si todas ya lo tienen, lo quita; si no, lo pone y reemplaza el de otro tipo (una viñeta pasa
 * * a número). Los números se ponen de nuevo, desde el 1.
 */
export function toggleLines(text: string, selStart: number, selEnd: number, kind: LineKind): TextEdit {
  const from = text.lastIndexOf("\n", selStart - 1) + 1;
  // * Una selección que termina justo después de un salto de línea no toca la línea siguiente.
  const last = selEnd > selStart && text[selEnd - 1] === "\n" ? selEnd - 1 : selEnd;
  const lineEnd = text.indexOf("\n", last);
  const to = lineEnd === -1 ? text.length : lineEnd;
  const lines = text.slice(from, to).split("\n");
  const filled = lines.filter((line) => line.trim().length > 0);
  const targets = filled.length > 0 ? filled : lines;
  const remove = filled.length > 0 && filled.every((line) => lineKind(line, EDIT_PREFIX) === kind);

  let number = 0;
  const changed = lines
    .map((line) => {
      if (!targets.includes(line)) return line;
      const current = lineKind(line, EDIT_PREFIX);
      const bare = current ? line.replace(EDIT_PREFIX[current], "") : line;
      if (remove) return bare;
      number++;
      return (kind === "bullets" ? "- " : kind === "numbers" ? `${number}. ` : "> ") + bare;
    })
    .join("\n");
  const result = text.slice(0, from) + changed + text.slice(to);
  const end = from + changed.length;
  return selStart === selEnd ? { text: result, start: end, end } : { text: result, start: from, end };
}

/**
 * * Enter dentro de una lista o una cita, como en Word: la línea siguiente parte con su viñeta, su número siguiente o
 * * "> ". En una línea que solo tiene el inicio (sin texto), Enter lo quita y termina la lista. Fuera de ellas, null.
 */
export function continueLine(text: string, pos: number): TextEdit | null {
  const from = text.lastIndexOf("\n", pos - 1) + 1;
  const line = text.slice(from, pos);
  const kind = lineKind(line, EDIT_PREFIX);
  if (!kind) return null;
  const rest = text.slice(pos).split("\n")[0];
  if (line.replace(EDIT_PREFIX[kind], "").trim() === "" && rest.trim() === "")
    return { text: text.slice(0, from) + text.slice(pos + rest.length), start: from, end: from };
  const prefix =
    kind === "numbers"
      ? `${Number(/^\d+/.exec(line)?.[0]) + 1}${line.match(/^\d{1,3}([.)])/)?.[1]} `
      : kind === "quote"
        ? "> "
        : `${line[0]} `;
  const insert = `\n${prefix}`;
  return { text: text.slice(0, pos) + insert + text.slice(pos), start: pos + insert.length, end: pos + insert.length };
}
