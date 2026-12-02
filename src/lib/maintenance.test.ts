import { describe, expect, it } from "vitest";
import {
  canChangeStatus,
  canSeeMaintenance,
  formatAmount,
  parseAmount,
  parseMaintenanceParams,
  parseMaintenanceRequest,
  parseStatusChange,
} from "./maintenance";

const categories = [
  { id: "lighting", label: "Iluminación" },
  { id: "other", label: "Otro" },
];
const fields = {
  title: " Luminaria quemada ",
  description: "Pasaje 3",
  category: "lighting",
  priority: "normal",
  scope: "common",
  unitId: "",
};

describe("parseMaintenanceRequest", () => {
  it("una común no guarda vivienda (privacidad)", () => {
    expect(parseMaintenanceRequest({ ...fields, unitId: "u1" }, { categories, unitIds: ["u1"] })).toEqual({
      ok: true,
      input: {
        title: "Luminaria quemada",
        description: "Pasaje 3",
        category: "lighting",
        priority: "normal",
        scope: "common",
        unitId: undefined,
      },
    });
  });

  it("una de vivienda exige una de las viviendas permitidas", () => {
    const unit = { ...fields, scope: "unit" };
    expect(parseMaintenanceRequest({ ...unit, unitId: "u1" }, { categories, unitIds: ["u1"] })).toMatchObject({
      ok: true,
      input: { unitId: "u1" },
    });
    expect(parseMaintenanceRequest({ ...unit, unitId: "u2" }, { categories, unitIds: ["u1"] })).toMatchObject({
      ok: false,
      fieldErrors: { unitId: "Elige la vivienda." },
    });
  });

  it("marca cada campo inválido", () => {
    const parsed = parseMaintenanceRequest(
      { title: "", description: "", category: "x", priority: "y", scope: "z", unitId: "" },
      { categories, unitIds: [] },
    );
    expect(parsed.ok).toBe(false);
    if (!parsed.ok)
      expect(Object.keys(parsed.fieldErrors).toSorted()).toEqual(["category", "priority", "scope", "title"]);
  });
});

describe("estados", () => {
  it("una cerrada solo se reabre", () => {
    expect(canChangeStatus("open", "in_progress")).toBe(true);
    expect(canChangeStatus("in_progress", "resolved")).toBe(true);
    expect(canChangeStatus("resolved", "open")).toBe(true);
    expect(canChangeStatus("resolved", "discarded")).toBe(false);
    expect(canChangeStatus("open", "open")).toBe(false);
  });

  it("valida el cambio con nota, responsable, proveedor y costo", () => {
    expect(
      parseStatusChange(
        { status: "resolved", note: " Listo ", assignee: "", provider: "Eléctrico", amount: "$25.000" },
        "in_progress",
      ),
    ).toEqual({
      ok: true,
      change: { status: "resolved", note: "Listo", assignee: undefined, provider: "Eléctrico", amount: 25000 },
    });
    expect(
      parseStatusChange({ status: "discarded", note: "", assignee: "", provider: "", amount: "" }, "resolved"),
    ).toMatchObject({ ok: false });
    expect(
      parseStatusChange({ status: "resolved", note: "", assignee: "", provider: "", amount: "veinte" }, "open"),
    ).toMatchObject({
      ok: false,
      message: expect.stringContaining("costo"),
    });
  });
});

describe("parseAmount y formatAmount", () => {
  it("acepta montos con o sin puntos y signo", () => {
    expect(parseAmount("25.000")).toBe(25000);
    expect(parseAmount("$ 1.500")).toBe(1500);
    expect(parseAmount("")).toBeUndefined();
    expect(parseAmount("12,5")).toBeNull();
    expect(parseAmount("9999999999")).toBeNull();
  });

  it("muestra pesos chilenos sin decimales", () => {
    expect(formatAmount(25000)).toMatch(/^\$\s?25\.000$/);
  });
});

describe("canSeeMaintenance", () => {
  const viewer = { id: "ana", unitIds: ["u1"], manager: false };
  it("las comunes las ve todo el condominio; las de vivienda, esa vivienda, quien la reportó y la gestión", () => {
    expect(canSeeMaintenance({ scope: "common" }, viewer)).toBe(true);
    expect(canSeeMaintenance({ scope: "unit", unitId: "u1" }, viewer)).toBe(true);
    expect(canSeeMaintenance({ scope: "unit", unitId: "u2" }, viewer)).toBe(false);
    expect(canSeeMaintenance({ scope: "unit", unitId: "u2", reporterId: "ana" }, viewer)).toBe(true);
    expect(canSeeMaintenance({ scope: "unit", unitId: "u2" }, { ...viewer, manager: true })).toBe(true);
  });
});

describe("parseMaintenanceParams", () => {
  it("por defecto, las pendientes de todo tipo; ignora valores desconocidos", () => {
    expect(parseMaintenanceParams({})).toEqual({ filter: "pending", scope: undefined });
    expect(parseMaintenanceParams({ estado: "cerradas", tipo: "vivienda" })).toEqual({
      filter: "closed",
      scope: "unit",
    });
    expect(parseMaintenanceParams({ estado: "x", tipo: "y" })).toEqual({ filter: "pending", scope: undefined });
  });
});
