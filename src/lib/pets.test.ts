import { describe, expect, it } from "vitest";
import {
  censusSummary,
  chipInput,
  matchesPetSearch,
  nextPetPhotoSlot,
  parseLostNote,
  parsePet,
  petAccess,
  petAge,
  petSearchText,
  petSummary,
  sortPets,
  type PetFormFields,
} from "./pets";
import { searchWords } from "@/lib/search";

const now = new Date("2026-12-10T12:00:00Z");
const fields: PetFormFields = {
  unitId: "casa-4",
  name: " Rocco ",
  species: "dog",
  speciesOther: "",
  sex: "",
  size: "",
  color: "",
  breed: "",
  birthMonth: "",
  nationalRegistry: "",
  chip: "",
  lastVaccineOn: "",
};
const context = { unitIds: ["casa-4"], now };

describe("parsePet", () => {
  it("acepta lo mínimo: nombre y tipo", () => {
    const parsed = parsePet(fields, context);
    expect(parsed).toEqual({
      ok: true,
      unitId: "casa-4",
      input: expect.objectContaining({ name: "Rocco", species: "dog" }),
    });
  });

  it("exige nombre, tipo y una vivienda propia", () => {
    const parsed = parsePet({ ...fields, name: "", species: "", unitId: "casa-9" }, context);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(Object.keys(parsed.fieldErrors).sort()).toEqual(["name", "species", "unitId"]);
  });

  it("con tipo Otro, pide cuál", () => {
    const parsed = parsePet({ ...fields, species: "other" }, context);
    expect(parsed.ok || parsed.fieldErrors.speciesOther).toBeTruthy();
    expect(parsePet({ ...fields, species: "other", speciesOther: "Loro" }, context)).toMatchObject({
      ok: true,
      input: { speciesOther: "Loro" },
    });
  });

  it("guarda el tamaño solo en perros y el chip solo si está inscrita", () => {
    const cat = parsePet({ ...fields, species: "cat", size: "large", chip: "900000000000001" }, context);
    expect(cat).toMatchObject({ ok: true, input: { size: undefined, chip: undefined } });
    const bad = parsePet({ ...fields, nationalRegistry: "yes", chip: "123" }, context);
    expect(bad.ok).toBe(false);
    const good = parsePet({ ...fields, nationalRegistry: "yes", chip: "900000000000001" }, context);
    expect(good).toMatchObject({ ok: true, input: { nationalRegistry: true, chip: "900000000000001" } });
  });

  it("rechaza nacimiento o vacuna en el futuro", () => {
    expect(parsePet({ ...fields, birthMonth: "2027-01" }, context).ok).toBe(false);
    expect(parsePet({ ...fields, lastVaccineOn: "2026-12-11" }, context).ok).toBe(false);
    expect(parsePet({ ...fields, birthMonth: "2023-05", lastVaccineOn: "2026-03-01" }, context).ok).toBe(true);
  });
});

describe("edad y resúmenes", () => {
  it("calcula la edad desde el mes", () => {
    expect(petAge("2023-12", now)).toBe("3 años");
    expect(petAge("2025-08", now)).toBe("1 año y 4 meses");
    expect(petAge("2026-12", now)).toBe("Menos de un mes");
    expect(petAge("2027-01", now)).toBeUndefined();
  });

  it("resume la ficha y el censo", () => {
    expect(petSummary({ species: "dog", sex: "male", birthMonth: "2023-12" }, now)).toBe("Perro · Macho · 3 años");
    expect(censusSummary([{ species: "cat" }, { species: "dog" }, { species: "cat" }])).toBe("2 gatos · 1 perro");
  });

  it("ordena las perdidas primero y luego por nombre", () => {
    const sorted = sortPets([{ name: "Zeus" }, { name: "Ana" }, { name: "Kira", lostAt: "2026-12-10T10:00:00Z" }]);
    expect(sorted.map((pet) => pet.name)).toEqual(["Kira", "Ana", "Zeus"]);
  });

  it("ordena el censo por número de casa y dentro de cada una por nombre", () => {
    const pets = [
      { name: "Toby", unit: "Casa 14" },
      { name: "Zeus", unit: "Casa 4" },
      { name: "Ana", unit: "Casa 4" },
      { name: "Kira", unit: "Casa 2" },
    ];
    expect(sortPets(pets, (pet) => pet.unit).map((pet) => pet.name)).toEqual(["Kira", "Ana", "Zeus", "Toby"]);
  });
});

describe("petAccess", () => {
  const pet = { unitId: "casa-4", active: true };

  it("los titulares manejan las suyas; el residente solo las ve", () => {
    expect(petAccess({ role: "resident", units: [{ id: "casa-4", relation: "owner" }] }, pet)).toEqual({
      view: true,
      manage: true,
      report: true,
    });
    expect(petAccess({ role: "resident", units: [{ id: "casa-4", relation: "other" }] }, pet)).toEqual({
      view: true,
      manage: false,
      report: false,
    });
  });

  it("otro vecino solo ve las perdidas; la caseta ve todas y las reporta", () => {
    const neighbor = { role: "resident" as const, units: [{ id: "casa-1", relation: "owner" as const }] };
    expect(petAccess(neighbor, pet).view).toBe(false);
    expect(petAccess(neighbor, { ...pet, lostAt: "2026-12-10T10:00:00Z" }).view).toBe(true);
    expect(petAccess({ role: "concierge", units: [] }, pet)).toEqual({ view: true, manage: false, report: true });
    expect(petAccess({ role: "admin", units: [] }, pet)).toEqual({ view: true, manage: true, report: true });
    // * El comité, solo si la administración se lo habilitó.
    expect(petAccess({ role: "committee", units: [] }, pet).view).toBe(false);
    expect(petAccess({ role: "committee", committeeGrants: ["committeePets"], units: [] }, pet)).toEqual({
      view: true,
      manage: false,
      report: true,
    });
  });

  it("una dada de baja no se reporta", () => {
    expect(petAccess({ role: "admin", units: [] }, { ...pet, active: false }).report).toBe(false);
  });
});

describe("utilidades", () => {
  it("busca el primer lugar libre para una foto", () => {
    expect(nextPetPhotoSlot([], 1)).toBe(0);
    expect(nextPetPhotoSlot([{ sortOrder: 0 }], 1)).toBeUndefined();
    expect(nextPetPhotoSlot([{ sortOrder: 0 }, { sortOrder: 2 }], 3)).toBe(1);
  });

  it("deja solo dígitos en el chip y limita la nota", () => {
    expect(chipInput("900-000 000a000001234")).toBe("900000000000001");
    expect(parseLostNote("  ")).toEqual({ ok: true, note: undefined });
    expect(parseLostNote("x".repeat(301)).ok).toBe(false);
  });
});

describe("búsqueda en el censo", () => {
  it("encuentra sin importar mayúsculas ni tildes", () => {
    const pet = {
      id: "1",
      unitId: "casa-4",
      name: "Toby Móvil",
      species: "dog" as const,
      photos: [],
      active: true,
      createdAt: "",
    };
    expect(matchesPetSearch(petSearchText(pet, "Casa 4"), searchWords("toby movil"))).toBe(true);
    expect(matchesPetSearch(petSearchText(pet, "Casa 4"), searchWords("Perro casa 4"))).toBe(true);
    expect(matchesPetSearch(petSearchText(pet, "Casa 4"), searchWords("gato"))).toBe(false);
  });

  it("no busca por el chip y un número busca esa casa exacta", () => {
    const pet = {
      id: "1",
      unitId: "casa-4",
      name: "Toby",
      species: "dog" as const,
      chip: "900000000000014",
      photos: [],
      active: true,
      createdAt: "",
    };
    expect(matchesPetSearch(petSearchText(pet, "Casa 4"), searchWords("4"))).toBe(true);
    expect(matchesPetSearch(petSearchText(pet, "Casa 4"), searchWords("14"))).toBe(false);
    expect(matchesPetSearch(petSearchText(pet, "Casa 14"), searchWords("4"))).toBe(false);
    expect(matchesPetSearch(petSearchText(pet, "Casa 4"), searchWords("900000000000014"))).toBe(false);
  });
});
