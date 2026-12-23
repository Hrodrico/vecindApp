import { describe, expect, it } from "vitest";
import {
  committeeContacts,
  committeeFormOptions,
  committeePositionLabel,
  committeePositionOptions,
  parseCommitteeForm,
  parseCommitteePosition,
} from "./committee";

const positions = [
  { id: "chair", label: "Presidente/a", forms: { male: "Presidente", female: "Presidenta" } },
  { id: "cash", label: "Tesorería" },
];

describe("cargos del comité", () => {
  it("ofrece un cargo por opción, con su nombre neutro y en el orden de la config", () => {
    expect(committeePositionOptions(positions)).toEqual([
      { value: "chair", label: "Presidente/a" },
      { value: "cash", label: "Tesorería" },
    ]);
  });

  it("muestra el cargo en la forma que eligió la persona y, sin elegir, el neutro", () => {
    expect(committeePositionLabel("chair", positions, "female")).toBe("Presidenta");
    expect(committeePositionLabel("chair", positions, "male")).toBe("Presidente");
    expect(committeePositionLabel("chair", positions)).toBe("Presidente/a");
    expect(committeePositionLabel("cash", positions, "female")).toBe("Tesorería");
    expect(committeePositionLabel("gone", positions)).toBeUndefined();
    expect(committeePositionLabel(undefined, positions)).toBeUndefined();
  });

  it("ofrece las formas del cargo y el neutro, y nada si el cargo no tiene formas", () => {
    expect(committeeFormOptions("chair", positions)).toEqual([
      { value: "male", label: "Presidente" },
      { value: "female", label: "Presidenta" },
      { value: "", label: "Presidente/a" },
    ]);
    expect(committeeFormOptions("cash", positions)).toEqual([]);
    expect(committeeFormOptions(undefined, positions)).toEqual([]);
  });

  it("valida el cargo y la forma del formulario: vacío es sin cargo o el neutro", () => {
    expect(parseCommitteePosition("", positions)).toEqual({ ok: true, position: null });
    expect(parseCommitteePosition("chair", positions)).toEqual({ ok: true, position: "chair" });
    expect(parseCommitteePosition("chair:f", positions)).toEqual({ ok: false });
    expect(parseCommitteeForm("")).toEqual({ ok: true, form: null });
    expect(parseCommitteeForm("female")).toEqual({ ok: true, form: "female" });
    expect(parseCommitteeForm("otra")).toEqual({ ok: false });
  });

  it("ordena el directorio por cargo y luego por nombre, con los sin cargo al final", () => {
    const contacts = committeeContacts(
      [
        { personId: "1", name: "Zoe", position: undefined },
        { personId: "2", name: "Berta", position: "cash" },
        { personId: "3", name: "Ana", position: "cash" },
        { personId: "4", name: "Carla", position: "chair", form: "female", unitLabel: "Casa 4", phone: "9 0000 0004" },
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
