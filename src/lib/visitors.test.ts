import { describe, expect, it } from "vitest";
import type { BusySlot, ParkingReservation, VisitorEntry } from "@/types/content";
import type { ParkingSpot } from "@/types/site";
import {
  extendedStay,
  findReservationForVisitor,
  matchesVisitorQuery,
  overstaySlots,
  parseVisitorEntry,
  plateSchema,
  rutFromIdCardQr,
  rutSchema,
  visitorOccupancy,
  visitorStay,
  type VisitorFormFields,
} from "./visitors";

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
  foreignPlate: "",
  parking: "visitor_spot",
  spotId: "2",
};

describe("campos sueltos (validación al escribir)", () => {
  it("valida el RUT y lo deja normalizado", () => {
    expect(rutSchema.safeParse("12.345.678-5")).toMatchObject({ success: true, data: "12345678-5" });
    expect(rutSchema.safeParse("12.345.678-9").success).toBe(false);
  });

  it("valida la patente chilena o, si se marca, la extranjera", () => {
    expect(plateSchema(false).safeParse("bbcc-12")).toMatchObject({ success: true, data: "BBCC12" });
    expect(plateSchema(false).safeParse("AB123CD").success).toBe(false);
    expect(plateSchema(true).safeParse("AB123CD")).toMatchObject({ success: true, data: "AB123CD" });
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

  it("acepta una patente extranjera si se marca", () => {
    const result = parseVisitorEntry({ ...fields, plate: "AB 123 CD", foreignPlate: "on" }, context);
    expect(result).toMatchObject({ ok: true, input: { plate: "AB123CD" } });
  });

  it.each([
    [{ unitId: "casa-9" }, "unitId", "vivienda"],
    [{ kind: "otro" }, "kind", "tipo"],
    [{ firstName: " " }, "firstName", "nombre"],
    [{ lastName: "" }, "lastName", "apellido"],
    [{ rut: "12.345.678-9" }, "rut", "RUT"],
    [{ phone: "abc" }, "phone", "números"],
    [{ parking: "techo" }, "parking", "vehículo"],
    [{ plate: "" }, "plate", "patente"],
    [{ spotId: "9" }, "spotId", "estacionamiento"],
  ])("marca el campo inválido (%o)", (change, field, word) => {
    const result = parseVisitorEntry({ ...fields, ...change }, context);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.fieldErrors[field as keyof VisitorFormFields]).toContain(word);
  });

  it("devuelve el error de cada campo inválido a la vez", () => {
    const result = parseVisitorEntry({ ...fields, firstName: "", rut: "1-1" }, context);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.fieldErrors).sort()).toEqual(["firstName", "rut"]);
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

describe("visitorOccupancy", () => {
  const now = new Date("2026-12-01T15:10:00Z");
  const slot = (spotId: string, startsAt: string, endsAt: string): BusySlot => ({ spotId, startsAt, endsAt });

  it("ocupa el estacionamiento por el máximo de horas, sin preguntar cuánto se queda", () => {
    expect(visitorOccupancy([], "2", now, 8)).toEqual({
      startsAt: now,
      endsAt: new Date("2026-12-01T23:10:00Z"),
      shortened: false,
    });
  });

  it("termina donde empieza la siguiente reserva de ese estacionamiento", () => {
    const busy = [slot("2", "2026-12-01T18:00:00Z", "2026-12-01T19:00:00Z"), slot("1", "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z")];
    expect(visitorOccupancy(busy, "2", now, 8)).toMatchObject({ endsAt: new Date("2026-12-01T18:00:00Z"), shortened: true });
  });

  it("no ocupa un estacionamiento ya ocupado", () => {
    expect(visitorOccupancy([slot("2", "2026-12-01T15:00:00Z", "2026-12-01T17:00:00Z")], "2", now, 8)).toBeNull();
  });
});

describe("plazo de una visita", () => {
  const now = new Date("2026-12-01T15:10:00Z");
  const reservation = (id: string, startsAt: string, endsAt: string, extra: Partial<ParkingReservation> = {}): ParkingReservation => ({
    id,
    spotId: "2",
    unitId: "casa-1",
    residentId: "conserje",
    startsAt,
    endsAt,
    createdAt: startsAt,
    ...extra,
  });
  const own = reservation("propia", "2026-12-01T07:00:00Z", "2026-12-01T15:00:00Z");
  const entry: VisitorEntry = {
    id: "e1",
    unitId: "casa-1",
    kind: "visit",
    firstName: "Juan",
    lastName: "Pérez",
    rut: "12345678-5",
    plate: "BBCC12",
    parking: "visitor_spot",
    spotId: "2",
    reservationId: "propia",
    enteredAt: "2026-12-01T07:00:00Z",
  };

  it("avisa antes de que venza y marca el vencido", () => {
    const at = (endsAt: string) => visitorStay(entry, { endsAt }, now, 30)?.status;
    expect(at("2026-12-01T18:00:00Z")).toBe("ok");
    expect(at("2026-12-01T15:40:00Z")).toBe("soon");
    expect(at("2026-12-01T15:10:00Z")).toBe("overdue");
    expect(visitorStay({ ...entry, exitedAt: now.toISOString() }, own, now, 30)).toBeNull();
    expect(visitorStay({ ...entry, spotId: undefined }, own, now, 30)).toBeNull();
  });

  it("una visita vencida sigue ocupando su estacionamiento hasta una hora más", () => {
    expect(overstaySlots([entry], [own], now)).toEqual([
      { spotId: "2", startsAt: "2026-12-01T15:00:00Z", endsAt: "2026-12-01T16:10:00.000Z" },
    ]);
    expect(overstaySlots([{ ...entry, exitedAt: now.toISOString() }], [own], now)).toEqual([]);
    expect(overstaySlots([entry], [{ ...own, endsAt: "2026-12-01T18:00:00Z" }], now)).toEqual([]);
  });

  it("extiende desde ahora si ya venció, o desde el plazo si aún no vence", () => {
    expect(extendedStay(own, [own], 2, now)).toEqual({ endsAt: new Date("2026-12-01T17:10:00Z"), shortened: false });
    const later = { ...own, endsAt: "2026-12-01T16:00:00Z" };
    expect(extendedStay(later, [later], 1, now)).toEqual({ endsAt: new Date("2026-12-01T17:00:00Z"), shortened: false });
  });

  it("no pasa la siguiente reserva de ese estacionamiento", () => {
    const next = reservation("siguiente", "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z", { unitId: "casa-2" });
    const otherSpot = reservation("otro", "2026-12-01T15:30:00Z", "2026-12-01T17:00:00Z", { spotId: "1" });
    expect(extendedStay(own, [own, next, otherSpot], 4, now)).toEqual({ endsAt: new Date("2026-12-01T16:00:00Z"), shortened: true });
  });

  it("no extiende si otra reserva ya ocupa el estacionamiento", () => {
    const meanwhile = reservation("entremedio", "2026-12-01T15:05:00Z", "2026-12-01T16:00:00Z", { unitId: "casa-2" });
    expect(extendedStay(own, [own, meanwhile], 1, now)).toBeNull();
  });
});

describe("rutFromIdCardQr", () => {
  it("lee el RUT del enlace del Registro Civil", () => {
    expect(rutFromIdCardQr("https://portal.sidiv.registrocivil.cl/docstatus?RUN=12345678-5&type=CEDULA&serial=123&mrz=456")).toBe(
      "12345678-5",
    );
  });

  it("ignora un QR que no es de una cédula o con un RUT inválido", () => {
    expect(rutFromIdCardQr("https://example.com/otro")).toBeNull();
    expect(rutFromIdCardQr("hola")).toBeNull();
    expect(rutFromIdCardQr("https://portal.sidiv.registrocivil.cl/docstatus?RUN=12345678-9")).toBeNull();
  });
});

describe("matchesVisitorQuery", () => {
  const entry: VisitorEntry = {
    id: "e1",
    unitId: "casa-1",
    kind: "visit",
    firstName: "Juan",
    lastName: "Pérez",
    rut: "12345678-5",
    plate: "BBCC12",
    parking: "street",
    enteredAt: "2026-12-01T15:00:00Z",
  };

  it.each(["juan", "perez", "Juan Pérez", "bbcc-12", "12.345.678-5", "123456785", "casa 1", ""])("encuentra por %s", (query) => {
    expect(matchesVisitorQuery(entry, "Casa 1", query)).toBe(true);
  });

  it("no encuentra lo que no coincide", () => {
    expect(matchesVisitorQuery(entry, "Casa 1", "maria")).toBe(false);
    expect(matchesVisitorQuery(entry, "Casa 1", "juan soto")).toBe(false);
  });
});
