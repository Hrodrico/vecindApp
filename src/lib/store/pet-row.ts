import type { PetInput } from "@/types/content";

/** Ficha de una mascota como columnas de `pets`: la usan la app y la carga inicial (`npm run db:pets`). */
export const petRow = (input: PetInput) => ({
  name: input.name,
  species: input.species,
  species_other: input.speciesOther ?? null,
  sex: input.sex ?? null,
  size: input.size ?? null,
  color: input.color ?? null,
  breed: input.breed ?? null,
  birth_month: input.birthMonth ? `${input.birthMonth}-01` : null,
  national_registry: input.nationalRegistry ?? null,
  chip: input.chip ?? null,
  last_vaccine_on: input.lastVaccineOn ?? null,
});
