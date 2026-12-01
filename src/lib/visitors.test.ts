import { describe, expect, it } from "vitest";
import type { ParkingReservation } from "@/types/content";
import type { ParkingSpot } from "@/types/site";
import { findReservationForVisitor, normalizePlate, parseVisitorEntry, type VisitorFormFields } from "./visitors";

// * Datos propios del test: no dependen de la config de ningún condominio.
const spots: ParkingSpot[] = [
  { id: "1", label: "Estacionamiento 1" },
  { id: "2", label: "Estacionamiento 2" },
];
const context = { unitIds: ["casa-1", "casa-2"], spots };

const fields: VisitorFormFields = {
  unitId: "casa-1",
  kind: "visit",
  firstName: " Juan ",
  lastName: "Pérez",
  rut: "12.345.678-5",
  phone: "",
  plate: "ab-cd 12",
  parking: "visitor_spot",
  spotId: "2",
};

describe("normalizePlate", () => {
  it("deja la patente en mayúsculas y sin separadores", () => {
    expect(normalizePlate("ab-cd 12")).toBe("ABCD12");
    expect(normalizePlate("bb.cc.10")).toBe("BBCC10");
  });

  it("rechaza lo que no parece una patente", () => {
    expect(normalizePlate("A1")).toBeNull();
    expect(normalizePlate("ÑÑ1234")).toBeNull();
  });
});

describe("parseVisitorEntry", () => {
  it("normaliza nombre, RUT y patente", () => {
    expect(parseVisitorEntry(fields, context)).toEqual({
      ok: true,
      input: {
        unitId: "casa-1",
        kind: "visit",
        firstName: "Juan",
        lastName: "Pérez",
        rut: "12345678-5",
        phone: undefined,
        plate: "ABCD12",
        parking: "visitor_spot",
        spotId: "2",
      },
    });
  });

  it("sin vehículo no pide patente ni estacionamiento", () => {
    const result = parseVisitorEntry({ ...fields, parking: "none", plate: "", spotId: "" }, context);
    expect(result).toMatchObject({ ok: true, input: { parking: "none", plate: undefined, spotId: undefined } });
  });

  it("guarda el estacionamiento solo si es uno de visitas", () => {
    const result = parseVisitorEntry({ ...fields, parking: "street" }, context);
    expect(result).toMatchObject({ ok: true, input: { parking: "street", spotId: undefined } });
  });

  it.each([
    [{ unitId: "casa-9" }, "vivienda"],
    [{ kind: "otro" }, "tipo"],
    [{ firstName: " " }, "nombre"],
    [{ rut: "12.345.678-9" }, "RUT"],
    [{ parking: "techo" }, "vehículo"],
    [{ plate: "" }, "patente"],
    [{ spotId: "9" }, "estacionamiento"],
  ])("rechaza un dato inválido (%o)", (change, word) => {
    const result = parseVisitorEntry({ ...fields, ...change }, context);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain(word);
  });
});

describe("findReservationForVisitor", () => {
  const now = new Date("2026-12-01T15:10:00Z");
  const reservation = (id: string, startsAt: string, endsAt: string, extra: Partial<ParkingReservation> = {}): ParkingReservation => ({
    id,
    spotId: "2",
    unitId: "casa-1",
    residentId: "r",
    startsAt,
    endsAt,
    createdAt: "2026-12-01T10:00:00Z",
    ...extra,
  });

  it("vincula la reserva en curso de esa vivienda y ese estacionamiento", () => {
    const reservations = [
      reservation("otra-casa", "2026-12-01T15:00:00Z", "2026-12-01T17:00:00Z", { unitId: "casa-2" }),
      reservation("en-curso", "2026-12-01T15:00:00Z", "2026-12-01T17:00:00Z"),
    ];
    expect(findReservationForVisitor(reservations, "casa-1", "2", now)?.id).toBe("en-curso");
  });

  it("acepta que la visita llegue un poco antes, pero no horas antes", () => {
    const soon = [reservation("pronto", "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z")];
    const later = [reservation("tarde", "2026-12-01T18:00:00Z", "2026-12-01T19:00:00Z")];
    expect(findReservationForVisitor(soon, "casa-1", "2", now)?.id).toBe("pronto");
    expect(findReservationForVisitor(later, "casa-1", "2", now)).toBeUndefined();
  });

  it("ignora las canceladas y las terminadas", () => {
    const reservations = [
      reservation("cancelada", "2026-12-01T15:00:00Z", "2026-12-01T17:00:00Z", { cancelledAt: "2026-12-01T14:00:00Z" }),
      reservation("terminada", "2026-12-01T13:00:00Z", "2026-12-01T15:00:00Z"),
    ];
    expect(findReservationForVisitor(reservations, "casa-1", "2", now)).toBeUndefined();
  });
});
