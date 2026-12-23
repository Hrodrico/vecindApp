import { describe, expect, it } from "vitest";
import {
  committeeContacts,
  committeePositionLabel,
  committeePositionOptions,
  parseCommitteePosition,
} from "./committee";

const positions = [
  { id: "chair", label: "Presidente", femaleLabel: "Presidenta" },
  { id: "cash", label: "Tesorería" },
];

describe("cargos del comité", () => {
  it("ofrece cada cargo y su forma en femenino, en el orden de la config", () => {
    expect(committeePositionOptions(positions)).toEqual([
      { value: "chair", label: "Presidente" },
      { value: "chair:f", label: "Presidenta" },
      { value: "cash", label: "Tesorería" },
    ]);
  });

  it("muestra el nombre del cargo y nada si ya no existe", () => {
    expect(committeePositionLabel("chair:f", positions)).toBe("Presidenta");
    expect(committeePositionLabel("cash", positions)).toBe("Tesorería");
    expect(committeePositionLabel("cash:f", positions)).toBeUndefined();
    expect(committeePositionLabel("gone", positions)).toBeUndefined();
    expect(committeePositionLabel(undefined, positions)).toBeUndefined();
  });

  it("valida el cargo del formulario: vacío es sin cargo", () => {
    expect(parseCommitteePosition("", positions)).toEqual({ ok: true, position: null });
    expect(parseCommitteePosition("chair:f", positions)).toEqual({ ok: true, position: "chair:f" });
    expect(parseCommitteePosition("otro", positions)).toEqual({ ok: false });
  });

  it("ordena el directorio por cargo y luego por nombre, con los sin cargo al final", () => {
    const contacts = committeeContacts(
      [
        { personId: "1", name: "Zoe", position: undefined },
        { personId: "2", name: "Berta", position: "cash" },
        { personId: "3", name: "Ana", position: "cash" },
        { personId: "4", name: "Carla", position: "chair:f", unitLabel: "Casa 4", phone: "9 0000 0004" },
      ],
      positions,
    );
    expect(contacts.map((contact) => [contact.name, contact.role])).toEqual([
      ["Carla", "Presidenta"],
      ["Ana", "Tesorería"],
      ["Berta", "Tesorería"],
      ["Zoe", undefined],
    ]);
    expect(contacts[0]).toMatchObject({ id: "4", unitLabel: "Casa 4", phone: "9 0000 0004" });
  });
});
