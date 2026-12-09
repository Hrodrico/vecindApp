import { roleLabels } from "@/lib/roles";
import type { ResidentRole } from "@/types/content";

/**
 * * Cómo llama cada condominio al personal de la caseta: conserje o guardia (en Chile, quien hizo el curso OS10).
 * * Solo cambian los textos: el perfil, los permisos, las URL y el código siguen siendo `concierge`.
 */
export const BOOTH_TERMS = ["concierge", "guard"] as const;
export type BoothTerm = (typeof BOOTH_TERMS)[number];

export const DEFAULT_BOOTH_TERM: BoothTerm = "concierge";

/** Cómo se lee cada opción en Administración. */
export const boothTermLabels: Record<BoothTerm, { label: string; example: string }> = {
  concierge: { label: "Conserje", example: "Conserjería, conserjes" },
  guard: { label: "Guardia", example: "Guardia, guardias" },
};

export function isBoothTerm(value: unknown): value is BoothTerm {
  return typeof value === "string" && (BOOTH_TERMS as readonly string[]).includes(value);
}

const guardWords: Record<string, string> = {
  conserjería: "guardia",
  conserjeria: "guardia",
  conserjes: "guardias",
  conserje: "guardia",
};

/**
 * Pasa un texto escrito con "conserje" al nombre del condominio, respetando la mayúscula inicial:
 * "Turno de conserjería" → "Turno de guardia", "Conserjes" → "Guardias". Con "concierge", el texto tal cual.
 * * Los textos se escriben con "la conserjería" (no "a conserjería") para que también se lean bien con guardia.
 */
export function boothText(text: string, term: BoothTerm): string {
  if (term === "concierge") return text;
  return text.replace(/\b([Cc])onserj(ería|eria|es|e)\b/g, (word: string, first: string) => {
    const replacement = guardWords[word.toLowerCase()];
    return first === "C" ? replacement[0].toUpperCase() + replacement.slice(1) : replacement;
  });
}

/** Nombre del perfil con el nombre del condominio ("Conserjería" o "Guardia"). */
export function roleLabel(role: ResidentRole, term: BoothTerm): string {
  return boothText(roleLabels[role], term);
}
