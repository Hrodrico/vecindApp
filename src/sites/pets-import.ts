import type { PetInput, PetsImport } from "@/types/content";
import { parsePet } from "../lib/pets.ts";
import { normalizeSearch } from "../lib/search.ts";

/**
 * Carga inicial del censo de mascotas: valida cada mascota de `private/<id>/pets.json` con las mismas reglas del
 * formulario de la app (`parsePet`) y la asigna a su vivienda. Lo usa `npm run db:pets`.
 *
 * * Los avisos nombran cada mascota por su `source` (fila y vivienda), nunca por sus datos: se ven en la terminal.
 * ! Solo para la carga inicial: el script se detiene si el condominio ya tiene mascotas.
 */

export type PreparedPet = { source: string; unitId: string; input: PetInput; photo?: string };

export function preparePetsImport(
  data: PetsImport,
  units: { id: string; label: string }[],
  now: Date,
): { pets: PreparedPet[]; warnings: string[] } {
  const warnings: string[] = [];
  const pets: PreparedPet[] = [];
  const seen = new Set<string>();
  const unitByLabel = new Map(units.map((unit) => [normalizeSearch(unit.label), unit.id]));

  for (const pet of data.pets) {
    const unitId = unitByLabel.get(normalizeSearch(pet.unitLabel));
    if (!unitId) {
      warnings.push(`${pet.source}: la vivienda no existe en el condominio, se omite.`);
      continue;
    }
    const parsed = parsePet(
      {
        unitId,
        name: pet.name,
        species: pet.species,
        speciesOther: pet.speciesOther ?? "",
        sex: pet.sex ?? "",
        size: pet.size ?? "",
        color: pet.color ?? "",
        breed: pet.breed ?? "",
        birthMonth: pet.birthMonth ?? "",
        nationalRegistry: pet.nationalRegistry ?? "",
        chip: pet.chip ?? "",
        lastVaccineOn: pet.lastVaccineOn ?? "",
      },
      { unitIds: [unitId], now },
    );
    if (!parsed.ok) {
      const [field, message] = Object.entries(parsed.fieldErrors)[0] ?? ["ficha", parsed.message];
      warnings.push(`${pet.source}: ${field}: ${message} Se omite.`);
      continue;
    }
    // * El formulario se pudo enviar dos veces: la misma mascota en la misma vivienda entra una sola vez.
    const key = `${unitId}:${normalizeSearch(parsed.input.name)}`;
    if (seen.has(key)) {
      warnings.push(`${pet.source}: repetida (mismo nombre en la misma vivienda), se omite.`);
      continue;
    }
    seen.add(key);
    pets.push({ source: pet.source, unitId, input: parsed.input, photo: pet.photo });
  }
  return { pets, warnings };
}
