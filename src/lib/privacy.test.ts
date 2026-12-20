import { describe, expect, it } from "vitest";
import { defaultRetention } from "@/lib/retention";
import {
  PRIVACY_NOTICE_VERSION,
  controllerLabel,
  mustReadPrivacyNotice,
  parsePrivacyContact,
  privacyPurposeViews,
  privacyPurposes,
} from "./privacy";

describe("mustReadPrivacyNotice", () => {
  it("pide leerlo si no leyó la versión vigente", () => {
    expect(mustReadPrivacyNotice({ role: "resident", privacyNoticeRead: null })).toBe(true);
    expect(mustReadPrivacyNotice({ role: "admin", privacyNoticeRead: "2000-01-01" })).toBe(true);
    expect(mustReadPrivacyNotice({ role: "resident", privacyNoticeRead: PRIVACY_NOTICE_VERSION })).toBe(false);
  });

  it("no se lo pide a la cuenta compartida de la caseta", () => {
    expect(mustReadPrivacyNotice({ role: "concierge", privacyNoticeRead: null })).toBe(false);
  });
});

describe("privacyPurposeViews", () => {
  const retention = { ...defaultRetention(), visitors: 24 };

  it("muestra solo lo contratado y lo que no depende de nada", () => {
    const views = privacyPurposeViews({ modules: { visitors: true }, features: {} }, retention);
    expect(views.map((view) => view.id)).toEqual(["cuenta", "ingreso", "visitas", "registro"]);
  });

  it("los indicadores se informan solo si el condominio los contrató", () => {
    const ids = (indicators: boolean) =>
      privacyPurposeViews({ modules: { indicators }, features: {} }, retention).map((view) => view.id);
    expect(ids(true)).toContain("indicadores");
    expect(ids(false)).not.toContain("indicadores");
  });

  it("escribe los plazos elegidos", () => {
    const visitors = privacyPurposeViews({ modules: { visitors: true }, features: {} }, retention).find(
      (view) => view.id === "visitas",
    );
    expect(visitors?.durations[0]).toBe("Registro de ingresos: 24 meses.");
  });

  it("toda finalidad dice qué datos, para qué, quién y cuánto", () => {
    for (const item of privacyPurposes) {
      expect(item.data.length, item.id).toBeGreaterThan(0);
      expect(item.purpose, item.id).not.toBe("");
      expect(item.who, item.id).not.toBe("");
      expect(item.durations.length, item.id).toBeGreaterThan(0);
    }
  });
});

describe("controllerLabel", () => {
  it("usa el nombre que dio la administración o el de la comunidad", () => {
    expect(controllerLabel({ controllerName: "Comunidad Prueba", contactEmail: null }, "Prueba")).toBe(
      "Comunidad Prueba",
    );
    expect(controllerLabel({ controllerName: null, contactEmail: null }, "Prueba")).toBe(
      "la comunidad de copropietarios de Prueba",
    );
  });
});

describe("parsePrivacyContact", () => {
  it("normaliza el correo y deja vacío lo no escrito", () => {
    expect(
      parsePrivacyContact({ controllerName: "  Comunidad Prueba ", contactEmail: " Admin@Prueba.Invalid " }),
    ).toEqual({ ok: true, contact: { controllerName: "Comunidad Prueba", contactEmail: "admin@prueba.invalid" } });
    expect(parsePrivacyContact({ controllerName: "", contactEmail: "" })).toEqual({
      ok: true,
      contact: { controllerName: null, contactEmail: null },
    });
  });

  it("rechaza un correo mal escrito y un nombre largo", () => {
    const result = parsePrivacyContact({ controllerName: "x".repeat(121), contactEmail: "no-es-correo" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.controllerName).toMatch(/120/);
      expect(result.errors.contactEmail).toMatch(/correo/);
    }
  });
});
