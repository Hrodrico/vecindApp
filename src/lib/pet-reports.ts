import type { PetReportKind, PetReportOutcome, PetReportSpecies, PetSpecies } from "@/types/content";

/**
 * * "Vi una mascota suelta": lo que un vecino le avisa a la caseta, y el recordatorio general a las casas con perros o
 * * gatos.
 * ! La caseta tampoco sabe quién avisó, así que ningún texto lo insinúa.
 */

export const MAX_PET_REPORT_PLACE = 200;
/** Por persona, en 24 horas (la base repite el número en report_pet()). */
export const MAX_PET_REPORTS_PER_DAY = 5;

export const petReportKinds: { value: PetReportKind; label: string }[] = [
  { value: "loose", label: "Anda suelta" },
  { value: "waste", label: "Dejó fecas" },
];

export const petReportSpecies: { value: PetReportSpecies; label: string }[] = [
  { value: "dog", label: "Perro" },
  { value: "cat", label: "Gato" },
  { value: "other", label: "Otra mascota" },
];

/** Tipos a los que se les envía el recordatorio general. */
export type PetReminderSpecies = Extract<PetReportSpecies, "dog" | "cat">;
export const petReminderSpecies: { value: PetReminderSpecies; label: string }[] = [
  { value: "cat", label: "Casas con gatos" },
  { value: "dog", label: "Casas con perros" },
];

export type PetReportInput = { kind: PetReportKind; species: PetReportSpecies; place: string };

export function parsePetReport(fields: {
  kind: string;
  species: string;
  place: string;
}): { ok: true; input: PetReportInput } | { ok: false; message: string } {
  const kind = petReportKinds.find((option) => option.value === fields.kind)?.value;
  const species = petReportSpecies.find((option) => option.value === fields.species)?.value;
  const place = fields.place.trim();
  if (!kind) return { ok: false, message: "Elige qué pasó." };
  if (!species) return { ok: false, message: "Elige qué mascota es." };
  if (!place) return { ok: false, message: "Escribe dónde la viste." };
  if (place.length > MAX_PET_REPORT_PLACE)
    return { ok: false, message: `Como máximo ${MAX_PET_REPORT_PLACE} caracteres.` };
  return { ok: true, input: { kind, species, place } };
}

const nouns: Record<PetReportSpecies, string> = { dog: "Perro", cat: "Gato", other: "Mascota" };

/** "Gato suelto", "Fecas de perro". */
export function petReportTitle({ kind, species }: Pick<PetReportInput, "kind" | "species">): string {
  if (kind === "waste") return species === "other" ? "Fecas de mascota" : `Fecas de ${nouns[species].toLowerCase()}`;
  return `${nouns[species]} ${species === "other" ? "suelta" : "suelto"}`;
}

/** El tipo del aviso con el que calza una mascota del censo. */
export const petReportSpeciesOf = (species: PetSpecies): PetReportSpecies =>
  species === "dog" || species === "cat" ? species : "other";

/** Con qué lo puede cerrar el personal a mano ("notified" va solo, al avisar a la casa). */
export const isPetReportOutcome = (value: string): value is Exclude<PetReportOutcome, "expired" | "notified"> =>
  value === "logbook" || value === "gone";

export const petReportOutcomeLabels: Record<PetReportOutcome, string> = {
  notified: "Se avisó a su casa",
  logbook: "Quedó en el libro de novedades",
  gone: "Ya no estaba",
  expired: "Sin revisar en una semana",
};

/** Lo que lee quien avisó. Nunca de quién es la mascota. */
export const petReportReviewText: Record<Exclude<PetReportOutcome, "expired">, string> = {
  notified: "Ya se avisó a su casa",
  logbook: "La conserjería lo dejó anotado",
  gone: "La conserjería ya lo revisó",
};

/** Recordatorio general: a todas las casas con perros (o gatos), sin apuntar a nadie. */
export function petReminderText(species: PetReminderSpecies): { title: string; body: string } {
  const noun = nouns[species].toLowerCase();
  return {
    title: `Fecas de ${noun} en el condominio`,
    body: `Si el tuyo sale, ayúdanos a revisar y limpiar. Este mensaje va a todas las casas con ${noun}s.`,
  };
}
