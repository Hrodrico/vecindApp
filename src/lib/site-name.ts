/** El nombre completo, con el tipo de comunidad delante: "Condominio Santa Herminia IV". */
export function fullCommunityName(kind: string, name: string): string {
  return [kind, name]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" ");
}

/**
 * Nombre de la comunidad en su forma más corta, para un header sin espacio: la inicial de cada palabra con
 * mayúscula y los números (romanos o no) completos. "Santa Herminia IV" → "SH IV"; "Los Robles 2" → "LR 2".
 */
export function compactName(name: string): string {
  const words = name.trim().split(/\s+/);
  const numeral = (word: string) => /^([IVXLCDM]+|\d+)$/.test(word);
  const initials = words
    .filter((word) => !numeral(word) && /^\p{Lu}/u.test(word))
    .map((word) => word[0])
    .join("");
  return [initials, ...words.filter(numeral)].filter(Boolean).join(" ");
}
