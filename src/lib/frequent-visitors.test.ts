import { describe, expect, it } from "vitest";
import type { FrequentVisitor } from "@/types/content";
import {
  awaitsReview,
  canManageFrequentVisitors,
  findFrequentVisitor,
  frequentCount,
  frequentSearchText,
  frequentVisitorSummary,
  matchFrequentVisitors,
  movableFrequentVisitors,
  parseFrequentPlate,
  parseFrequentVisitor,
  MAX_FREQUENT_PLATES,
  type FrequentVisitorFormFields,
} from "./frequent-visitors";

// * Datos propios del test: no dependen de la config de ningún condominio.
function visitor(overrides: Partial<FrequentVisitor> = {}): FrequentVisitor {
  return {
    id: "fv-1",
    unitId: "casa-1",
    firstName: "Ana",
    lastName: "Pérez",
    rut: "12345678-5",
    status: "approved",
    plates: [{ id: "p-1", plate: "BBCC12", approved: true }],
    requestedBy: "vecino-1",
    createdAt: "2026-12-01T12:00:00.000Z",
    ...overrides,
  };
}

const fields: FrequentVisitorFormFields = {
  unitId: "casa-1",
  firstName: " Ana ",
  lastName: "Pérez",
  rut: "12.345.678-5",
  foreignDocument: "",
  relation: "",
  plate: "",
  foreignPlate: "",
};

describe("canManageFrequentVisitors", () => {
  it("las piden el propietario, su cónyuge y el arrendatario, no un residente (puede ser menor de edad)", () => {
    expect(canManageFrequentVisitors("owner")).toBe(true);
    expect(canManageFrequentVisitors("owner_spouse")).toBe(true);
    expect(canManageFrequentVisitors("tenant")).toBe(true);
    expect(canManageFrequentVisitors("other")).toBe(false);
    expect(canManageFrequentVisitors(undefined)).toBe(false);
  });
});

describe("frequentCount y awaitsReview", () => {
  it("cuentan pendientes y aprobadas de la vivienda, no rechazadas ni dadas de baja", () => {
    const list = [
      visitor(),
      visitor({ id: "2", status: "pending" }),
      visitor({ id: "3", status: "rejected" }),
      visitor({ id: "4", status: "removed" }),
      visitor({ id: "5", unitId: "casa-2" }),
    ];
    expect(frequentCount(list, "casa-1")).toBe(2);
  });

  it("espera el visto bueno una visita pendiente o una patente nueva de una aprobada", () => {
    expect(awaitsReview(visitor({ status: "pending" }))).toBe(true);
    expect(awaitsReview(visitor())).toBe(false);
    expect(awaitsReview(visitor({ plates: [{ id: "p", plate: "XX1111", approved: false }] }))).toBe(true);
  });
});

describe("findFrequentVisitor", () => {
  const list = [
    visitor(),
    visitor({ id: "pendiente", rut: "11111111-1", status: "pending" }),
    visitor({ id: "otra", unitId: "casa-2", rut: "22222222-2", plates: [] }),
    visitor({ id: "extranjera", rut: undefined, foreignId: "AAB123456", plates: [] }),
  ];

  it("reconoce por RUT o documento solo una aprobada de esa vivienda", () => {
    expect(findFrequentVisitor(list, { unitId: "casa-1", rut: "12345678-5" })?.id).toBe("fv-1");
    expect(findFrequentVisitor(list, { unitId: "casa-1", foreignId: "AAB123456" })?.id).toBe("extranjera");
    expect(findFrequentVisitor(list, { unitId: "casa-1", rut: "11111111-1" })).toBeUndefined();
    expect(findFrequentVisitor(list, { unitId: "casa-1", rut: "22222222-2" })).toBeUndefined();
  });

  it("sin documento, por una patente aprobada", () => {
    expect(findFrequentVisitor(list, { unitId: "casa-1", plate: "BBCC12" })?.id).toBe("fv-1");
    const pendingPlate = [visitor({ plates: [{ id: "p", plate: "BBCC12", approved: false }] })];
    expect(findFrequentVisitor(pendingPlate, { unitId: "casa-1", plate: "BBCC12" })).toBeUndefined();
  });

  it("con documento no se reconoce por la patente (otra persona en el mismo auto)", () => {
    expect(findFrequentVisitor(list, { unitId: "casa-1", rut: "99999999-9", plate: "BBCC12" })).toBeUndefined();
  });

  it("dice de qué viviendas es frecuente, para orientar a conserjería", () => {
    const shared = [visitor(), visitor({ id: "b", unitId: "casa-2" })];
    expect(matchFrequentVisitors(shared, { rut: "12345678-5" }).map((v) => v.unitId)).toEqual(["casa-1", "casa-2"]);
  });
});

describe("movableFrequentVisitors", () => {
  it("al mudarse se lleva solo las vigentes que pidió para esa vivienda", () => {
    const list = [
      visitor(),
      visitor({ id: "de-otro", requestedBy: "vecino-2" }),
      visitor({ id: "de-la-administracion", requestedBy: undefined }),
      visitor({ id: "baja", status: "removed" }),
      visitor({ id: "pendiente", status: "pending" }),
    ];
    expect(movableFrequentVisitors(list, "vecino-1", "casa-1").map((v) => v.id)).toEqual(["fv-1", "pendiente"]);
  });
});

describe("parseFrequentVisitor", () => {
  const context = { unitIds: ["casa-1"] };

  it("normaliza nombre, RUT y patente; relación y patente son opcionales", () => {
    expect(parseFrequentVisitor(fields, context)).toEqual({
      ok: true,
      input: {
        unitId: "casa-1",
        firstName: "Ana",
        lastName: "Pérez",
        rut: "12345678-5",
        relation: undefined,
        plates: [],
      },
    });
    const withAll = parseFrequentVisitor({ ...fields, relation: "household_worker", plate: "bbcc12" }, context);
    expect(withAll.ok && withAll.input).toMatchObject({ relation: "household_worker", plates: ["BBCC12"] });
  });

  it("acepta un pasaporte si es extranjera", () => {
    const parsed = parseFrequentVisitor({ ...fields, rut: "aab 123456", foreignDocument: "on" }, context);
    expect(parsed.ok && parsed.input).toMatchObject({ foreignId: "AAB123456" });
  });

  it("marca cada campo inválido", () => {
    const parsed = parseFrequentVisitor(
      { ...fields, unitId: "casa-9", firstName: "", rut: "12.345.678-9", relation: "jefe", plate: "123" },
      context,
    );
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(Object.keys(parsed.fieldErrors).sort()).toEqual(["firstName", "plate", "relation", "rut", "unitId"]);
  });
});

describe("parseFrequentPlate", () => {
  it("valida la patente y el máximo por visita", () => {
    expect(parseFrequentPlate("bbcc-12", false, 0)).toEqual({ ok: true, plate: "BBCC12" });
    expect(parseFrequentPlate("ab123cd", true, 0)).toEqual({ ok: true, plate: "AB123CD" });
    expect(parseFrequentPlate("bbcc-12", false, MAX_FREQUENT_PLATES).ok).toBe(false);
    expect(parseFrequentPlate("1", false, 0).ok).toBe(false);
  });
});

describe("textos del libro", () => {
  it("resume relación, documento y patentes", () => {
    expect(frequentVisitorSummary(visitor({ relation: "family" }))).toBe("Familiar · RUT 12.345.678-5 · BBCC-12");
  });

  it("se encuentra por nombre sin tildes, vivienda, RUT sin puntos ni guion y patente", () => {
    const text = frequentSearchText(visitor(), "Casa 1");
    for (const word of ["perez", "casa", "123456785", "bbcc12"]) expect(text).toContain(word);
  });
});
