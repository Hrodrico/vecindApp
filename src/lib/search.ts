/**
 * Búsqueda en listas (visitas, vecinos): sin tildes, sin mayúsculas y por palabras. El servidor arma
 * el texto de cada fila con `normalizeSearch` y el navegador filtra con `matchesSearch`.
 */

/** Sin tildes, en minúsculas y con un solo espacio entre palabras. */
export function normalizeSearch(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Palabras de lo que se escribió en el buscador; sin puntos ni guiones, para RUT y patentes. */
export function searchWords(query: string): string[] {
  return normalizeSearch(query).replace(/[.-]/g, "").split(" ").filter(Boolean);
}

/** ¿El texto de la fila tiene todas las palabras? Sin palabras, todo coincide. */
export function matchesSearch(text: string | undefined, words: string[]): boolean {
  return words.every((word) => text?.includes(word));
}

/** Como `matchesSearch`, pero un número busca esa casa exacta: "casa 4" no trae la 14 ni la 40. */
export function matchesExactNumbers(text: string, words: string[]): boolean {
  const numbers = (text.match(/\d+/g) ?? []).map(Number);
  return words.every((word) => (/^\d+$/.test(word) ? numbers.includes(Number(word)) : text.includes(word)));
}

const numbersIn = (text: string) => text.match(/\d+/g) ?? [];

/**
 * Opciones de una lista que coinciden con lo escrito (ej: viviendas al escribir "14"), las más exactas
 * primero: la que tiene ese mismo número ("Casa 14"), luego las que empiezan con él ("Casa 140") y al
 * final el resto. Sin nada escrito, todas en su orden.
 */
export function searchOptions<T extends { label: string }>(options: T[], query: string): T[] {
  const words = searchWords(query);
  if (!words.length) return options;
  const numbers = words.filter((word) => /^\d+$/.test(word));
  const rank = (label: string) => {
    const own = numbersIn(label).map((n) => String(Number(n)));
    const wanted = numbers.map((n) => String(Number(n)));
    if (wanted.length && wanted.every((n) => own.includes(n))) return 0;
    if (wanted.length && wanted.every((n) => own.some((o) => o.startsWith(n)))) return 1;
    return 2;
  };
  return options
    .map((option, index) => ({ option, index, text: normalizeSearch(option.label), rank: rank(option.label) }))
    .filter(({ text }) => matchesSearch(text, words))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ option }) => option);
}

/** La opción que corresponde sin duda a lo escrito: la única que coincide o la única con ese número exacto. */
export function exactOption<T extends { label: string }>(options: T[], query: string): T | undefined {
  const found = searchOptions(options, query);
  if (found.length === 1) return found[0];
  const text = normalizeSearch(query);
  const sameLabel = found.filter((option) => normalizeSearch(option.label) === text);
  if (sameLabel.length === 1) return sameLabel[0];
  const numbers = searchWords(query).filter((word) => /^\d+$/.test(word));
  if (!numbers.length) return undefined;
  const sameNumber = found.filter((option) => {
    const own = numbersIn(option.label).map((n) => String(Number(n)));
    return numbers.every((n) => own.includes(String(Number(n))));
  });
  return sameNumber.length === 1 ? sameNumber[0] : undefined;
}
