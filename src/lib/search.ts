/**
 * Búsqueda en listas (visitas, vecinos): sin tildes, sin mayúsculas y por palabras. El servidor arma
 * el texto de cada fila con `normalizeSearch` y el navegador filtra con `matchesSearch`.
 */

/** Sin tildes, en minúsculas y con un solo espacio entre palabras. */
export function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Palabras de lo que se escribió en el buscador; sin puntos ni guiones, para RUT y patentes. */
export function searchWords(query: string): string[] {
  return normalizeSearch(query).replace(/[.-]/g, "").split(" ").filter(Boolean);
}

/** ¿El texto de la fila tiene todas las palabras? Sin palabras, todo coincide. */
export function matchesSearch(text: string | undefined, words: string[]): boolean {
  return words.every((word) => text?.includes(word));
}
