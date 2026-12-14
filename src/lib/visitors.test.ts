import { describe, expect, it } from "vitest";
import type { BusySlot, ParkingReservation, VisitorEntry } from "@/types/content";
import type { ParkingSpot } from "@/types/site";
import {
  extendedStay,
  findReservationForVisitor,
  matchesVisitorQuery,
  overstaySlots,
  parseVisitorEntry,
  visitorName,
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
  unidentified: "",
  description: "",
  company: "",
  firstName: " Juan ",
  lastName: "Pérez",
  rut: "12.345.678-5",
  foreignDocument: "",
  phone: "",
  plate: "ab-cd 12",
  foreignPlate: "",
  parking: "visitor_spot",
  spotId: "2",
};

describe("parseVisitorEntry", () => {
  it("el teléfono se pide según el condominio: oculto no se guarda, obligatorio no puede ir vacío", () => {
    const required = parseVisitorEntry(fields, { ...context, phone: "required" });
    expect(required.ok || required.fieldErrors.phone).toBe("Este campo es requerido");
    const hidden = parseVisitorEntry({ ...fields, phone: "9 1234 5678" }, { ...context, phone: "hidden" });
    expect(hidden.ok && hidden.input.phone).toBeUndefined();
    const optional = parseVisitorEntry({ ...fields, phone: "912345678" }, context);
    expect(optional.ok && optional.input.phone).toBe("9 1234 5678");
  });

  it("una visita extranjera entra con su pasaporte en vez del RUT", () => {
    const parsed = parseVisitorEntry({ ...fields, rut: "aab 123456", foreignDocument: "on" }, context);
    expect(parsed).toMatchObject({ ok: true, input: { foreignId: "AAB123456" } });
    if (parsed.ok) expect(parsed.input.rut).toBeUndefined();
    expect(parseVisitorEntry({ ...fields, rut: "x", foreignDocument: "on" }, context)).toMatchObject({
      ok: false,
      fieldErrors: { rut: expect.stringContaining("pasaporte") },
    });
  });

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
    [{ firstName: " " }, "firstName", "requerido"],
    [{ lastName: "" }, "lastName", "requerido"],
    [{ rut: "12.345.678-9" }, "rut", "RUT"],
    [{ phone: "abc" }, "phone", "dígitos"],
    [{ phone: "97148575" }, "phone", "dígitos"],
    [{ firstName: "Juan2" }, "firstName", "letras"],
    [{ lastName: "Pérez!" }, "lastName", "letras"],
    [{ parking: "techo" }, "parking", "vehículo"],
    [{ plate: "" }, "plate", "patente"],
    [{ spotId: "9" }, "spotId", "estacionamiento"],
  ])("marca el campo inválido (%o)", (change, field, word) => {
    const result = parseVisitorEntry({ ...fields, ...change }, context);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.fieldErrors[field as keyof VisitorFormFields]).toContain(word);
  });

  it.each([
    ["+56 9 7214 5566", "9 7214 5566"],
    ["972145566", "9 7214 5566"],
    ["9 7214 5566", "9 7214 5566"],
    ["56972145566", "9 7214 5566"],
    ["+54 9 11 2345 6789", "+54 9 11 2345 6789"],
  ])("acepta el teléfono %s", (phone, saved) => {
    const result = parseVisitorEntry({ ...fields, phone }, context);
    expect(result.ok && result.input.phone).toBe(saved);
  });

  it("acepta nombres con tildes, ñ, apóstrofo y guion", () => {
    const result = parseVisitorEntry({ ...fields, firstName: "María José", lastName: "O'Higgins Peña-Soto" }, context);
    expect(result.ok).toBe(true);
  });

  it("devuelve el error de cada campo inválido a la vez", () => {
    const result = parseVisitorEntry({ ...fields, firstName: "", rut: "1-1" }, context);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.fieldErrors).sort()).toEqual(["firstName", "rut"]);
  });
});

describe("registro sin identificar", () => {
  const quick = { ...fields, kind: "delivery", unidentified: "on", firstName: "", lastName: "", rut: "" };

  it("un repartidor entra sin nombre ni documento, con su patente", () => {
    const result = parseVisitorEntry({ ...quick, parking: "street", spotId: "" }, context);
    expect(result).toEqual({
      ok: true,
      input: {
        unitId: "casa-1",
        kind: "delivery",
        unidentified: true,
        phone: undefined,
        plate: "ABCD12",
        parking: "street",
        spotId: undefined,
      },
    });
  });

  it("ignora nombre y RUT escritos antes de marcar la casilla", () => {
    const result = parseVisitorEntry({ ...quick, kind: "ride", firstName: "Juan", rut: "1-1" }, context);
    expect(result.ok && result.input).toMatchObject({ unidentified: true, kind: "ride" });
    expect(result.ok && result.input.firstName).toBeUndefined();
  });

  it("sin vehículo pide una descripción, y la guarda", () => {
    const none = { ...quick, parking: "none", plate: "", spotId: "" };
    const missing = parseVisitorEntry(none, context);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.fieldErrors.description).toMatch(/describe cómo reconocerlo/);

    const result = parseVisitorEntry({ ...none, description: "  Rappi,   bicicleta roja " }, context);
    expect(result.ok && result.input.description).toBe("Rappi, bicicleta roja");
  });

  it("una visita o un servicio siempre se identifican, aunque llegue la casilla", () => {
    for (const kind of ["visit", "contractor"]) {
      const result = parseVisitorEntry({ ...quick, kind }, context);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(Object.keys(result.fieldErrors).sort()).toEqual(["firstName", "lastName", "rut"]);
    }
  });

  it("muestra la descripción o el tipo en vez del nombre", () => {
    expect(visitorName({ kind: "delivery", description: "Rappi, bicicleta roja" })).toBe("Rappi, bicicleta roja");
    expect(visitorName({ kind: "ride" })).toBe("Transporte sin identificar");
    expect(visitorName({ kind: "visit", firstName: "Juan", lastName: "Pérez" })).toBe("Juan Pérez");
  });
});

describe("findReservationForVisitor", () => {
  const now = new Date("2026-12-01T15:10:00Z");
  const reservation = (
    id: string,
    startsAt: string,
    endsAt: string,
    extra: Partial<ParkingReservation> = {},
  ): ParkingReservation => ({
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

  it("no usa el estacionamiento de un permiso por obra", () => {
    const permit = reservation("obra", "2026-12-01T11:00:00Z", "2026-12-01T23:00:00Z", { permitId: "p1" });
    expect(findReservationForVisitor([permit], "casa-1", "2", now)).toBeUndefined();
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
    const busy = [
      slot("2", "2026-12-01T18:00:00Z", "2026-12-01T19:00:00Z"),
      slot("1", "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z"),
    ];
    expect(visitorOccupancy(busy, "2", now, 8)).toMatchObject({
      endsAt: new Date("2026-12-01T18:00:00Z"),
      shortened: true,
    });
  });

  it("no ocupa un estacionamiento ya ocupado", () => {
    expect(visitorOccupancy([slot("2", "2026-12-01T15:00:00Z", "2026-12-01T17:00:00Z")], "2", now, 8)).toBeNull();
  });
});

describe("plazo de una visita", () => {
  const now = new Date("2026-12-01T15:10:00Z");
  const reservation = (
    id: string,
    startsAt: string,
    endsAt: string,
    extra: Partial<ParkingReservation> = {},
  ): ParkingReservation => ({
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
    expect(extendedStay(later, [later], 1, now)).toEqual({
      endsAt: new Date("2026-12-01T17:00:00Z"),
      shortened: false,
    });
  });

  it("no pasa la siguiente reserva de ese estacionamiento", () => {
    const next = reservation("siguiente", "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z", { unitId: "casa-2" });
    const otherSpot = reservation("otro", "2026-12-01T15:30:00Z", "2026-12-01T17:00:00Z", { spotId: "1" });
    expect(extendedStay(own, [own, next, otherSpot], 4, now)).toEqual({
      endsAt: new Date("2026-12-01T16:00:00Z"),
      shortened: true,
    });
  });

  it("no extiende si otra reserva ya ocupa el estacionamiento", () => {
    const meanwhile = reservation("entremedio", "2026-12-01T15:05:00Z", "2026-12-01T16:00:00Z", { unitId: "casa-2" });
    expect(extendedStay(own, [own, meanwhile], 1, now)).toBeNull();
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

  it.each(["juan", "perez", "Juan Pérez", "bbcc-12", "12.345.678-5", "123456785", "casa 1", ""])(
    "encuentra por %s",
    (query) => {
      expect(matchesVisitorQuery(entry, "Casa 1", query)).toBe(true);
    },
  );

  it("encuentra un ingreso sin identificar por su descripción", () => {
    const quick: VisitorEntry = {
      id: "e2",
      unitId: "casa-1",
      kind: "delivery",
      unidentified: true,
      description: "Rappi, bicicleta roja",
      parking: "none",
      enteredAt: "2026-12-01T15:00:00Z",
    };
    expect(matchesVisitorQuery(quick, "Casa 1", "rappi")).toBe(true);
  });

  it("no encuentra lo que no coincide", () => {
    expect(matchesVisitorQuery(entry, "Casa 1", "maria")).toBe(false);
    expect(matchesVisitorQuery(entry, "Casa 1", "juan soto")).toBe(false);
  });
});
