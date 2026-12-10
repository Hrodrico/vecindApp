import { z } from "zod";
import { REQUIRED_MESSAGE, requiredText } from "@/lib/form-schemas";
import { normalizeSearch, searchWords } from "@/lib/search";
import type { Pet, PetInput, PetPhoto, PetSex, PetSize, PetSpecies, ResidentRole, UnitRelation } from "@/types/content";
import { can } from "@/lib/roles";
import { isUnitHolder } from "@/lib/residents";

/**
 * * Censo de mascotas: reglas puras. Las registran y editan los titulares de la vivienda (propietario, cónyuge o
 * * arrendatario: un residente puede ser menor de edad) y la administración. Una vivienda puede tener varias.
 */

export const petSpeciesLabels: Record<PetSpecies, string> = {
  dog: "Perro",
  cat: "Gato",
  hamster: "Hámster",
  rabbit: "Conejo",
  turtle: "Tortuga",
  ferret: "Hurón",
  other: "Otro",
};
export const petSpecies = Object.keys(petSpeciesLabels) as PetSpecies[];

/** En plural, para el resumen del censo ("3 perros · 2 gatos"). */
const speciesPlurals: Record<PetSpecies, [string, string]> = {
  dog: ["perro", "perros"],
  cat: ["gato", "gatos"],
  hamster: ["hámster", "hámsteres"],
  rabbit: ["conejo", "conejos"],
  turtle: ["tortuga", "tortugas"],
  ferret: ["hurón", "hurones"],
  other: ["otra", "otras"],
};

export const petSexLabels: Record<PetSex, string> = { male: "Macho", female: "Hembra" };
export const petSexes = Object.keys(petSexLabels) as PetSex[];

export const petSizeLabels: Record<PetSize, string> = { small: "Pequeño", medium: "Mediano", large: "Grande" };
export const petSizes = Object.keys(petSizeLabels) as PetSize[];

/** Mascotas perdidas cuyo aviso cada persona ocultó en su inicio (ids, separados por coma). */
export const DISMISSED_LOST_PETS_COOKIE = "dismissed_lost_pets";

export const MAX_PET_NAME = 40;
export const MAX_PET_SPECIES_OTHER = 40;
export const MAX_PET_COLOR = 120;
export const MAX_PET_BREED = 60;
export const MAX_LOST_NOTE = 300;

/** ¿Puede registrar y editar las mascotas de su vivienda? Los titulares (la administración, por su permiso). */
export function canManageOwnPets(relation: UnitRelation | undefined): boolean {
  return isUnitHolder(relation);
}

/** Especie para mostrar: la de la lista o, si es "Otro", la que escribieron (ej: "Loro"). */
export function petSpeciesLabel(pet: Pick<PetInput, "species" | "speciesOther">): string {
  return pet.species === "other" && pet.speciesOther ? pet.speciesOther : petSpeciesLabels[pet.species];
}

/**
 * Edad a partir del mes de nacimiento ("AAAA-MM"): "3 años", "1 año y 4 meses", "5 meses" o "Menos de un mes".
 * Undefined sin fecha o si es futura.
 */
export function petAge(birthMonth: string | undefined, now: Date): string | undefined {
  const match = birthMonth?.match(/^(\d{4})-(\d{2})$/);
  if (!match) return undefined;
  const months = (now.getFullYear() - Number(match[1])) * 12 + (now.getMonth() + 1 - Number(match[2]));
  if (months < 0) return undefined;
  if (months === 0) return "Menos de un mes";
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const yearText = years === 1 ? "1 año" : `${years} años`;
  const monthText = rest === 1 ? "1 mes" : `${rest} meses`;
  if (!years) return monthText;
  return rest ? `${yearText} y ${monthText}` : yearText;
}

/** Línea corta de la ficha: "Perro · Macho · 3 años". */
export function petSummary(pet: Pick<Pet, "species" | "speciesOther" | "sex" | "birthMonth">, now: Date): string {
  return [petSpeciesLabel(pet), pet.sex && petSexLabels[pet.sex], petAge(pet.birthMonth, now)]
    .filter(Boolean)
    .join(" · ");
}

/** Resumen del censo por especie, de la más común a la menos: "8 perros · 5 gatos · 1 conejo". */
export function censusSummary(pets: Pick<Pet, "species">[]): string {
  const counts = new Map<PetSpecies, number>();
  for (const pet of pets) counts.set(pet.species, (counts.get(pet.species) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || petSpecies.indexOf(a[0]) - petSpecies.indexOf(b[0]))
    .map(([species, count]) => `${count} ${speciesPlurals[species][count === 1 ? 0 : 1]}`)
    .join(" · ");
}

/**
 * Perdidas primero (la más reciente arriba), luego por vivienda en orden numérico ("Casa 4" antes que "Casa 14")
 * y dentro de cada una por nombre.
 */
export function sortPets<T extends Pick<Pet, "name" | "lostAt">>(
  pets: T[],
  unitLabel: (pet: T) => string = () => "",
): T[] {
  return [...pets].sort((a, b) => {
    if (a.lostAt && b.lostAt) return b.lostAt.localeCompare(a.lostAt);
    if (a.lostAt || b.lostAt) return a.lostAt ? -1 : 1;
    return unitLabel(a).localeCompare(unitLabel(b), "es", { numeric: true }) || a.name.localeCompare(b.name, "es");
  });
}

/**
 * Texto en el que busca el censo (sin tildes ni mayúsculas): nombre, especie, raza, color y vivienda.
 * ! Sin el chip: sus 15 dígitos calzaban con el número de cualquier casa.
 */
export function petSearchText(pet: Pet, unitLabel: string): string {
  return normalizeSearch([pet.name, petSpeciesLabel(pet), pet.breed, pet.color, unitLabel].filter(Boolean).join(" "));
}

/** ¿Calza con lo buscado? Un número busca esa casa exacta: "casa 4" no trae la 14 ni la 40. */
export function matchesPetSearch(text: string, words: string[]): boolean {
  const numbers = (text.match(/\d+/g) ?? []).map(Number);
  return words.every((word) => (/^\d+$/.test(word) ? numbers.includes(Number(word)) : text.includes(word)));
}

export function matchesPet(pet: Pet, unitLabel: string, query: string): boolean {
  return matchesPetSearch(petSearchText(pet, unitLabel), searchWords(query));
}

export type PetFormFields = {
  unitId: string;
  name: string;
  species: string;
  speciesOther: string;
  sex: string;
  size: string;
  color: string;
  breed: string;
  /** "AAAA-MM" (input type="month"). */
  birthMonth: string;
  /** "yes", "no" o vacío. */
  nationalRegistry: string;
  chip: string;
  /** "AAAA-MM-DD". */
  lastVaccineOn: string;
};

export type PetField = keyof PetFormFields;
export type PetFieldErrors = Partial<Record<PetField | "photo", string>>;
export type ParsedPet =
  { ok: true; unitId: string; input: PetInput } | { ok: false; message: string; fieldErrors: PetFieldErrors };

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Como máximo ${max} caracteres.`)
    .transform((value) => value || undefined);

const optionalChoice = <T extends string>(values: readonly T[], invalid: string) =>
  z
    .string()
    .refine((value) => value === "" || values.includes(value as T), invalid)
    .transform((value) => (value ? (value as T) : undefined));

/** Mes de nacimiento: "AAAA-MM", no futuro ni de hace más de 40 años. */
function birthMonthSchema(now: Date) {
  return z
    .string()
    .trim()
    .refine((value) => value === "" || /^\d{4}-(0[1-9]|1[0-2])$/.test(value), "Elige el mes y el año.")
    .refine((value) => {
      if (!value) return true;
      const [year, month] = value.split("-").map(Number);
      const months = (now.getFullYear() - year) * 12 + (now.getMonth() + 1 - month);
      return months >= 0 && months <= 40 * 12;
    }, "El nacimiento no puede ser en el futuro.")
    .transform((value) => value || undefined);
}

/** Fecha de la última vacuna: no futura. */
function vaccineSchema(now: Date) {
  return z
    .string()
    .trim()
    .refine((value) => value === "" || /^\d{4}-\d{2}-\d{2}$/.test(value), "Elige la fecha.")
    .refine((value) => !value || value <= now.toISOString().slice(0, 10), "La vacuna no puede ser en el futuro.")
    .transform((value) => value || undefined);
}

/** Solo dígitos mientras se escribe el chip. */
export function chipInput(value: string): string {
  return value.replace(/\D/g, "").slice(0, 15);
}

/**
 * Valida y normaliza la ficha de una mascota. Obligatorios: vivienda, nombre y tipo (la foto la revisa la acción).
 * El tamaño solo se guarda en los perros y el chip solo si está inscrita en el Registro Nacional.
 */
export function parsePet(fields: PetFormFields, context: { unitIds: string[]; now: Date }): ParsedPet {
  const fieldErrors: PetFieldErrors = {};
  if (!context.unitIds.includes(fields.unitId))
    fieldErrors.unitId = fields.unitId ? "Elige la vivienda." : REQUIRED_MESSAGE;

  const name = requiredText("nombre", MAX_PET_NAME).safeParse(fields.name);
  const species = z
    .string()
    .min(1, REQUIRED_MESSAGE)
    .refine((value) => petSpecies.includes(value as PetSpecies), "Elige un tipo de la lista.")
    .transform((value) => value as PetSpecies)
    .safeParse(fields.species);
  const other = species.success && species.data === "other";
  const speciesOther = (other ? requiredText("tipo", MAX_PET_SPECIES_OTHER) : z.string()).safeParse(
    fields.speciesOther,
  );
  const sex = optionalChoice(petSexes, "Elige macho o hembra.").safeParse(fields.sex);
  const size = optionalChoice(petSizes, "Elige un tamaño de la lista.").safeParse(fields.size);
  const color = optionalText(MAX_PET_COLOR).safeParse(fields.color);
  const breed = optionalText(MAX_PET_BREED).safeParse(fields.breed);
  const birthMonth = birthMonthSchema(context.now).safeParse(fields.birthMonth);
  const registry = optionalChoice(["yes", "no"] as const, "Elige sí o no.").safeParse(fields.nationalRegistry);
  const registered = registry.success && registry.data === "yes";
  const chip = z
    .string()
    .trim()
    .refine((value) => value === "" || /^\d{15}$/.test(value), "El chip tiene 15 dígitos.")
    .safeParse(registered ? fields.chip : "");
  const vaccine = vaccineSchema(context.now).safeParse(fields.lastVaccineOn);

  const checks = [
    ["name", name],
    ["species", species],
    ["speciesOther", speciesOther],
    ["sex", sex],
    ["size", size],
    ["color", color],
    ["breed", breed],
    ["birthMonth", birthMonth],
    ["nationalRegistry", registry],
    ["chip", chip],
    ["lastVaccineOn", vaccine],
  ] as const;
  for (const [field, result] of checks)
    if (!result.success) fieldErrors[field] = result.error.issues[0]?.message ?? "Revisa este campo.";

  const first = Object.values(fieldErrors)[0];
  if (
    first ||
    !name.success ||
    !species.success ||
    !speciesOther.success ||
    !sex.success ||
    !size.success ||
    !color.success ||
    !breed.success ||
    !birthMonth.success ||
    !registry.success ||
    !chip.success ||
    !vaccine.success
  )
    return { ok: false, message: first ?? "Revisa los datos.", fieldErrors };

  return {
    ok: true,
    unitId: fields.unitId,
    input: {
      name: name.data,
      species: species.data,
      speciesOther: other ? speciesOther.data.trim() : undefined,
      sex: sex.data,
      size: species.data === "dog" ? size.data : undefined,
      color: color.data,
      breed: breed.data,
      birthMonth: birthMonth.data,
      nationalRegistry: registry.data === undefined ? undefined : registry.data === "yes",
      chip: chip.data || undefined,
      lastVaccineOn: vaccine.data,
    },
  };
}

/** Nota de la mascota perdida ("Se escapó por el portón el martes"): opcional y corta. */
export function parseLostNote(value: string): { ok: true; note?: string } | { ok: false; message: string } {
  const note = value.trim();
  if (note.length > MAX_LOST_NOTE) return { ok: false, message: `Como máximo ${MAX_LOST_NOTE} caracteres.` };
  return { ok: true, note: note || undefined };
}

/** Quien mira una mascota: su perfil y sus viviendas (con su relación en cada una). */
export type PetViewer = { role: ResidentRole; units: { id: string; relation?: UnitRelation }[] };

export type PetAccess = {
  /** Ver la ficha: su vivienda, el personal y el comité o, si está perdida, todo el condominio. */
  view: boolean;
  /** Editarla, sus fotos y darla de baja: los titulares de su vivienda y la administración. */
  manage: boolean;
  /** Reportarla perdida o encontrada: quien la maneja, la conserjería y el comité (ej: un vecino les avisa). */
  report: boolean;
};

/** Lo mismo que deciden las políticas de `pets` en la base. */
export function petAccess(viewer: PetViewer, pet: Pick<Pet, "unitId" | "active" | "lostAt">): PetAccess {
  const membership = viewer.units.find((unit) => unit.id === pet.unitId);
  const manage = can(viewer.role, "pets:manage-any") || (Boolean(membership) && canManageOwnPets(membership?.relation));
  const report = pet.active && (manage || can(viewer.role, "pets:report-any"));
  const view =
    Boolean(membership) || can(viewer.role, "pets:view-all") || (pet.active && Boolean(pet.lostAt)) || manage;
  return { view, manage, report };
}

/** Primer lugar libre para una foto nueva (las posiciones van de 0 a `max - 1`), o undefined si ya están todas. */
export function nextPetPhotoSlot(photos: Pick<PetPhoto, "sortOrder">[], max: number): number | undefined {
  for (let slot = 0; slot < max; slot++) if (!photos.some((photo) => photo.sortOrder === slot)) return slot;
  return undefined;
}
