import { describe, expect, it } from "vitest";
import {
  canChangeStatus,
  canCommentMaintenance,
  canSeeMaintenance,
  confirmationState,
  formatAmount,
  isOverdue,
  maintenanceAlerts,
  maintenanceDueAt,
  MAX_COMMENT,
  parseMaintenanceComment,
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

describe("plazos según la prioridad", () => {
  const dueHours = { urgent: 48, normal: 168 };
  const created = "2026-12-01T12:00:00Z";
  const urgent = { createdAt: created, priority: "urgent" as const, status: "open" as const };

  it("vence a las horas configuradas desde que se reportó", () => {
    expect(maintenanceDueAt(urgent, dueHours).toISOString()).toBe("2026-12-03T12:00:00.000Z");
    expect(maintenanceDueAt({ ...urgent, priority: "normal" }, dueHours).toISOString()).toBe(
      "2026-12-08T12:00:00.000Z",
    );
  });

  it("solo una pendiente queda vencida", () => {
    const later = new Date("2026-12-04T00:00:00Z");
    expect(isOverdue(urgent, new Date("2026-12-02T00:00:00Z"), dueHours)).toBe(false);
    expect(isOverdue(urgent, later, dueHours)).toBe(true);
    expect(isOverdue({ ...urgent, status: "resolved" }, later, dueHours)).toBe(false);
  });

  it("el aviso cuenta urgentes y vencidas pendientes", () => {
    const later = new Date("2026-12-04T00:00:00Z");
    const normal = { ...urgent, priority: "normal" as const };
    const alerts = maintenanceAlerts([urgent, normal, { ...urgent, status: "discarded" }], later, dueHours);
    expect(alerts).toEqual({ urgent: 1, overdue: 1 });
  });
});

describe("confirmationState", () => {
  const resolved = { status: "resolved" as const, resolvedAt: "2026-12-01T12:00:00Z" };

  it("espera la respuesta de quien reportó y se confirma sola tras los días", () => {
    expect(confirmationState(resolved, new Date("2026-12-05T12:00:00Z"), 7)).toBe("pending");
    expect(confirmationState(resolved, new Date("2026-12-09T12:00:00Z"), 7)).toBe("auto");
  });

  it("distingue quién la cerró", () => {
    const now = new Date("2026-12-02T12:00:00Z");
    const confirmed = { ...resolved, confirmedAt: "2026-12-02T10:00:00Z" };
    expect(confirmationState({ ...confirmed, confirmedByReporter: true }, now, 7)).toBe("reporter");
    expect(confirmationState({ ...confirmed, confirmedByReporter: false }, now, 7)).toBe("manager");
    expect(confirmationState({ ...resolved, status: "open" }, now, 7)).toBeNull();
  });
});

describe("preguntas y respuestas", () => {
  it("valida el texto", () => {
    expect(parseMaintenanceComment("  ¿Cuándo?  ")).toEqual({ ok: true, body: "¿Cuándo?" });
    expect(parseMaintenanceComment("   ").ok).toBe(false);
    expect(parseMaintenanceComment("a".repeat(MAX_COMMENT + 1)).ok).toBe(false);
  });

  it("preguntan la gestión, quien reportó y, en las de vivienda, esa vivienda", () => {
    const common = { scope: "common" as const, reporterId: "ana" };
    const unit = { scope: "unit" as const, unitId: "casa-1", reporterId: "ana" };
    const beto = { id: "beto", unitIds: ["casa-1"], manager: false };
    expect(canCommentMaintenance(common, beto)).toBe(false);
    expect(canCommentMaintenance(common, { ...beto, id: "ana" })).toBe(true);
    expect(canCommentMaintenance(common, { ...beto, manager: true })).toBe(true);
    expect(canCommentMaintenance(unit, beto)).toBe(true);
  });
});
