import { describe, expect, it } from "vitest";
import { MAX_PET_REMOVAL_TEXT, parsePetRemoval, parsePetRemovalReply, petRemovalMode } from "./pet-removals";

describe("petRemovalMode", () => {
  const pet = { unitId: "casa-4", active: true };
  const owner = { role: "resident" as const, units: [{ id: "casa-4", relation: "owner" as const }] };

  it("el titular da de baja la suya y pide la que exige autorización", () => {
    expect(petRemovalMode(owner, pet)).toBe("direct");
    expect(petRemovalMode(owner, { ...pet, managed: true })).toBe("request");
  });

  it("la administración da de baja cualquiera", () => {
    expect(petRemovalMode({ role: "admin", units: [] }, { ...pet, managed: true })).toBe("direct");
  });

  it("el resto de la casa, la caseta y otra vivienda, ninguna", () => {
    const other = { role: "resident" as const, units: [{ id: "casa-4", relation: "other" as const }] };
    const neighbor = { role: "resident" as const, units: [{ id: "casa-1", relation: "owner" as const }] };
    for (const viewer of [other, neighbor, { role: "concierge" as const, units: [] }])
      expect(petRemovalMode(viewer, { ...pet, managed: true })).toBeUndefined();
  });

  it("ni una que ya salió del censo", () => {
    expect(petRemovalMode(owner, { ...pet, active: false })).toBeUndefined();
  });
});

describe("parsePetRemoval", () => {
  it("lleva un motivo de la lista y la nota sin espacios", () => {
    expect(parsePetRemoval({ reason: "died", note: " " })).toEqual({
      ok: true,
      input: { reason: "died", note: undefined },
    });
    expect(parsePetRemoval({ reason: "", note: "" })).toEqual({ ok: false, message: "Elige un motivo." });
    expect(parsePetRemoval({ reason: "toString", note: "" }).ok).toBe(false);
  });

  it("Otro pide escribirlo, y no más largo que lo que guarda la base", () => {
    expect(parsePetRemoval({ reason: "other", note: " " })).toEqual({ ok: false, message: "Escribe el motivo." });
    expect(parsePetRemoval({ reason: "died", note: "a".repeat(MAX_PET_REMOVAL_TEXT + 1) }).ok).toBe(false);
  });
});

describe("parsePetRemovalReply", () => {
  it("no autorizarla lleva el porqué; autorizarla, no", () => {
    expect(parsePetRemovalReply({ approve: true, reply: "" })).toEqual({ ok: true });
    expect(parsePetRemovalReply({ approve: false, reply: " " }).ok).toBe(false);
    expect(parsePetRemovalReply({ approve: false, reply: " Sigue ahí " })).toEqual({ ok: true, reply: "Sigue ahí" });
  });
});
