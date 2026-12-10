import { describe, expect, it } from "vitest";
import type { PetsImport } from "@/types/content";
import { preparePetsImport } from "./pets-import";

const units = [
  { id: "u1", label: "Casa 1" },
  { id: "u2", label: "Casa 2" },
];
const now = new Date("2026-12-10T12:00:00Z");
const pet = (overrides: Partial<PetsImport["pets"][number]> = {}): PetsImport["pets"][number] => ({
  source: "fila 2 · Casa 1",
  unitLabel: "Casa 1",
  name: "Luna",
  species: "dog",
  ...overrides,
});

describe("preparePetsImport", () => {
  it("valida con las reglas del formulario y asigna la vivienda", () => {
    const { pets, warnings } = preparePetsImport(
      {
        pets: [
          pet({
            size: "medium",
            birthMonth: "2020-03",
            nationalRegistry: "yes",
            chip: "900000000000001",
            photo: "mascota/luna.jpg",
          }),
        ],
      },
      units,
      now,
    );
    expect(warnings).toEqual([]);
    expect(pets).toEqual([
      {
        source: "fila 2 · Casa 1",
        unitId: "u1",
        photo: "mascota/luna.jpg",
        input: expect.objectContaining({
          name: "Luna",
          species: "dog",
          size: "medium",
          birthMonth: "2020-03",
          nationalRegistry: true,
          chip: "900000000000001",
        }),
      },
    ]);
  });

  it("omite con un aviso la vivienda inexistente, la ficha inválida y la repetida", () => {
    const { pets, warnings } = preparePetsImport(
      {
        pets: [
          pet({ source: "fila 2 · Casa 9", unitLabel: "Casa 9" }),
          pet({ source: "fila 3 · Casa 1", species: "" }),
          pet({ source: "fila 4 · Casa 2", unitLabel: "Casa 2", name: "Michi", species: "cat" }),
          pet({ source: "fila 5 · Casa 2", unitLabel: "Casa 2", name: "michi", species: "cat" }),
        ],
      },
      units,
      now,
    );
    expect(pets.map((p) => p.source)).toEqual(["fila 4 · Casa 2"]);
    expect(warnings).toEqual([
      "fila 2 · Casa 9: la vivienda no existe en el condominio, se omite.",
      expect.stringMatching(/^fila 3 · Casa 1: species: /),
      "fila 5 · Casa 2: repetida (mismo nombre en la misma vivienda), se omite.",
    ]);
  });

  it("como el formulario: el tamaño solo en perros y el chip solo si está inscrita", () => {
    const { pets } = preparePetsImport(
      { pets: [pet({ species: "cat", size: "large", nationalRegistry: "no", chip: "900000000000001" })] },
      units,
      now,
    );
    expect(pets[0].input.size).toBeUndefined();
    expect(pets[0].input.chip).toBeUndefined();
  });
});
