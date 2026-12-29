import { describe, expect, it } from "vitest";
import type { ParkingReservation } from "@/types/content";
import type { ParkingRules } from "@/types/content";
import type { FeatureKey, ParkingNotice, ParkingSpot } from "@/types/site";
import {
  activeNotices,
  availableSpots,
  bookingDays,
  currentForUnit,
  durationOptions,
  overlaps,
  parkingChanges,
  reservedLaterToday,
  spotLight,
  spotStatus,
  startTimeOptions,
  remainingForUnit,
  validateReservation,
  validateReservations,
  type ReservationRequest,
} from "./parking";

// * Reglas propias del test (no las del condominio activo), para que no dependan de la config.
const rules: ParkingRules = { maxHours: 8, maxActivePerUnit: 2, bookingWindowDays: 3, slotMinutes: 30 };
const spots: ParkingSpot[] = [
  { id: "1", label: "E1", accessible: true },
  { id: "2", label: "E2" },
  { id: "3", label: "E3" },
];
const TZ = "America/Santiago";
const now = new Date("2026-12-01T15:10:00Z"); // 12:10 en Santiago (verano, UTC-3)
const at = (iso: string) => new Date(iso);

let counter = 0;
function reservation(
  spotId: string,
  unitId: string,
  startsAt: string,
  endsAt: string,
  extra: Partial<ParkingReservation> = {},
): ParkingReservation {
  counter += 1;
  return {
    id: `r${counter}`,
    spotId,
    unitId,
    residentId: "x",
    startsAt,
    endsAt,
    createdAt: now.toISOString(),
    ...extra,
  };
}

function request(overrides: Partial<ReservationRequest> = {}): ReservationRequest {
  return {
    spotId: "2",
    unitId: "casa-1",
    startsAt: at("2026-12-01T16:00:00Z"),
    endsAt: at("2026-12-01T18:00:00Z"),
    acceptsAccessibleTerms: false,
    ...overrides,
  };
}

const validate = (req: ReservationRequest, reservations: ParkingReservation[] = []) =>
  validateReservation(req, { now, spots, rules, reservations })?.code ?? null;

describe("overlaps", () => {
  it("detecta rangos que se cruzan", () => {
    expect(
      overlaps(at("2026-12-01T10:00Z"), at("2026-12-01T12:00Z"), at("2026-12-01T11:00Z"), at("2026-12-01T13:00Z")),
    ).toBe(true);
  });

  it("permite reservas seguidas (una termina cuando empieza la otra)", () => {
    expect(
      overlaps(at("2026-12-01T10:00Z"), at("2026-12-01T12:00Z"), at("2026-12-01T12:00Z"), at("2026-12-01T13:00Z")),
    ).toBe(false);
  });
});

describe("validateReservation", () => {
  it("acepta una reserva válida", () => {
    expect(validate(request())).toBeNull();
  });

  it("rechaza un estacionamiento inexistente", () => {
    expect(validate(request({ spotId: "99" }))).toBe("spot-not-found");
  });

  it("rechaza un término anterior o igual al inicio", () => {
    expect(validate(request({ endsAt: at("2026-12-01T16:00:00Z") }))).toBe("invalid-range");
  });

  it("exige bloques de 30 minutos", () => {
    expect(validate(request({ startsAt: at("2026-12-01T16:10:00Z") }))).toBe("not-aligned");
  });

  it("permite reservar el bloque en curso", () => {
    expect(validate(request({ startsAt: at("2026-12-01T15:00:00Z") }))).toBeNull();
  });

  it("rechaza un bloque que ya terminó", () => {
    expect(validate(request({ startsAt: at("2026-12-01T14:30:00Z") }))).toBe("in-past");
  });

  it("permite hasta 8 horas y rechaza más", () => {
    expect(validate(request({ endsAt: at("2026-12-02T00:00:00Z") }))).toBeNull();
    expect(validate(request({ endsAt: at("2026-12-02T00:30:00Z") }))).toBe("too-long");
  });

  it("rechaza reservas fuera de la ventana de días", () => {
    expect(validate(request({ startsAt: at("2026-12-04T15:00:00Z"), endsAt: at("2026-12-04T16:00:00Z") }))).toBeNull();
    expect(validate(request({ startsAt: at("2026-12-04T15:30:00Z"), endsAt: at("2026-12-04T16:00:00Z") }))).toBe(
      "too-far",
    );
  });

  it("exige aceptar mover el vehículo en un estacionamiento accesible", () => {
    expect(validate(request({ spotId: "1" }))).toBe("accessible-terms");
    expect(validate(request({ spotId: "1", acceptsAccessibleTerms: true }))).toBeNull();
  });

  it("rechaza un estacionamiento ocupado en ese horario", () => {
    const taken = [reservation("2", "casa-9", "2026-12-01T17:00:00Z", "2026-12-01T19:00:00Z")];
    expect(validate(request(), taken)).toBe("spot-taken");
    expect(validate(request({ spotId: "3" }), taken)).toBeNull();
  });

  it("ignora reservas canceladas al ver si está ocupado", () => {
    const cancelled = [
      reservation("2", "casa-9", "2026-12-01T17:00:00Z", "2026-12-01T19:00:00Z", { cancelledAt: now.toISOString() }),
    ];
    expect(validate(request(), cancelled)).toBeNull();
  });

  it("limita las reservas vigentes por vivienda, no por persona", () => {
    const own = [
      reservation("3", "casa-1", "2026-12-01T20:00:00Z", "2026-12-01T21:00:00Z", { residentId: "a" }),
      reservation("3", "casa-1", "2026-12-02T20:00:00Z", "2026-12-02T21:00:00Z", { residentId: "b" }),
    ];
    expect(validate(request(), own)).toBe("unit-limit");
    expect(validate(request({ unitId: "casa-2" }), own)).toBeNull();
  });

  it("no cuenta reservas terminadas ni canceladas para el tope", () => {
    const old = [
      reservation("3", "casa-1", "2026-12-01T10:00:00Z", "2026-12-01T11:00:00Z"),
      reservation("3", "casa-1", "2026-12-02T20:00:00Z", "2026-12-02T21:00:00Z", { cancelledAt: now.toISOString() }),
    ];
    expect(validate(request(), old)).toBeNull();
  });
});

describe("validateReservations", () => {
  const taken = (spotId: string, permitId?: string) => ({
    ...reservation(spotId, "casa-1", "2026-12-01T20:00:00Z", "2026-12-01T21:00:00Z"),
    ...(permitId && { permitId }),
  });
  const limit = { ...rules, maxActivePerUnit: 3 };
  const many = Array.from({ length: 5 }, (_, i) => ({ id: `v${i}`, label: `Visita ${i}` }));
  const check = (count: number, reservations: ParkingReservation[]) =>
    validateReservations(
      { ...request(), unitId: "casa-1", spotIds: many.slice(0, count).map(({ id }) => id) },
      { now, spots: many, rules: limit, reservations },
    );

  it("acepta varios hasta el máximo de la vivienda", () => {
    expect(check(3, [])).toBeNull();
    expect(check(4, [])).toMatchObject({ code: "unit-limit", message: expect.stringContaining("te quedan 3") });
    expect(check(0, [])).toMatchObject({ message: "Elige al menos un estacionamiento." });
  });

  it("un permiso por obra descuenta uno, aunque ocupe varios días", () => {
    const permit = [taken("x", "obra"), taken("y", "obra")];
    expect(remainingForUnit(permit, "casa-1", limit, now)).toBe(2);
    expect(check(2, permit)).toBeNull();
    expect(check(3, permit)).toMatchObject({ code: "unit-limit", message: expect.stringContaining("te quedan 2") });
  });
});

describe("currentForUnit", () => {
  it("cuenta solo las reservas en curso o futuras de la vivienda", () => {
    const list = [
      reservation("2", "casa-1", "2026-12-01T15:00:00Z", "2026-12-01T16:00:00Z"),
      reservation("2", "casa-1", "2026-12-01T10:00:00Z", "2026-12-01T11:00:00Z"),
      reservation("2", "casa-2", "2026-12-01T18:00:00Z", "2026-12-01T19:00:00Z"),
    ];
    expect(currentForUnit(list, "casa-1", now)).toHaveLength(1);
  });

  it("un permiso por obra cuenta como una, aunque ocupe varios días", () => {
    const day = (n: number) => ({
      ...reservation("2", "casa-1", `2026-12-0${n}T11:00:00Z`, `2026-12-0${n}T23:00:00Z`),
      permitId: "obra",
    });
    const visit = reservation("3", "casa-1", "2026-12-02T15:00:00Z", "2026-12-02T16:00:00Z");
    expect(currentForUnit([day(2), visit, day(3), day(4)], "casa-1", now)).toHaveLength(2);
  });
});

describe("availableSpots", () => {
  it("excluye los estacionamientos con reservas que se cruzan", () => {
    const list = [reservation("1", "casa-1", "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z")];
    const free = availableSpots(spots, list, at("2026-12-01T16:30:00Z"), at("2026-12-01T18:00:00Z"));
    expect(free.map((spot) => spot.id)).toEqual(["2", "3"]);
  });
});

describe("spotStatus", () => {
  it("marca ocupado con la reserva en curso", () => {
    const current = reservation("2", "casa-1", "2026-12-01T15:00:00Z", "2026-12-01T16:00:00Z");
    expect(spotStatus("2", [current], now)).toEqual({ state: "occupied", current });
  });

  it("marca libre con la próxima reserva", () => {
    const later = reservation("2", "casa-1", "2026-12-01T19:00:00Z", "2026-12-01T20:00:00Z");
    const sooner = reservation("2", "casa-2", "2026-12-01T17:00:00Z", "2026-12-01T18:00:00Z");
    expect(spotStatus("2", [later, sooner], now)).toEqual({ state: "free", next: sooner });
  });

  it("marca libre sin próxima si no hay reservas", () => {
    expect(spotStatus("2", [], now)).toEqual({ state: "free", next: undefined });
  });
});

describe("spotLight", () => {
  const at15 = at("2026-12-01T15:00:00Z");
  it("en amarillo si está libre y una reserva empieza dentro de una hora", () => {
    const next = reservation("2", "casa-1", "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z");
    expect(spotLight({ state: "free", next }, at15)).toBe("soon");
  });

  it("en verde si la próxima reserva empieza en más de una hora", () => {
    const next = reservation("2", "casa-1", "2026-12-01T16:30:00Z", "2026-12-01T17:00:00Z");
    expect(spotLight({ state: "free", next }, at15)).toBe("free");
    expect(spotLight({ state: "free" }, at15)).toBe("free");
  });

  it("en rojo si está ocupado", () => {
    const current = reservation("2", "casa-1", "2026-12-01T14:00:00Z", "2026-12-01T16:00:00Z");
    expect(spotLight({ state: "occupied", current }, at15)).toBe("occupied");
  });
});

describe("parkingChanges", () => {
  const at15 = at("2026-12-01T15:00:00Z");
  const later = reservation("2", "casa-1", "2026-12-01T18:00:00Z", "2026-12-02T02:00:00Z");

  it("vuelve a leer la página al empezar y al terminar cada reserva (lo que pasó la ocupación a las 18:00)", () => {
    expect(parkingChanges([later], at15)).toEqual(["2026-12-01T18:00:00.000Z", "2026-12-02T02:00:00.000Z"]);
  });

  it("con anticipación, también cuando pasa a amarillo, sin repetir ni volver al pasado", () => {
    const ongoing = reservation("3", "casa-2", "2026-12-01T14:00:00Z", "2026-12-01T18:00:00Z");
    expect(parkingChanges([later, ongoing], at15, 60)).toEqual([
      "2026-12-01T17:00:00.000Z",
      "2026-12-01T18:00:00.000Z",
      "2026-12-02T02:00:00.000Z",
    ]);
  });

  it("ignora las canceladas y las terminadas", () => {
    const cancelled = { ...later, cancelledAt: "2026-12-01T10:00:00Z" };
    const ended = reservation("4", "casa-1", "2026-12-01T10:00:00Z", "2026-12-01T12:00:00Z");
    expect(parkingChanges([cancelled, ended], at15, 60)).toEqual([]);
  });
});

describe("opciones del formulario", () => {
  it("ofrece horas de hoy desde el bloque en curso", () => {
    const options = startTimeOptions("2026-12-01", now, rules, TZ);
    expect(options[0]).toBe("12:00");
    expect(options.at(-1)).toBe("23:30");
  });

  it("corta las horas al final de la ventana", () => {
    const options = startTimeOptions("2026-12-04", now, rules, TZ);
    expect(options.at(-1)).toBe("12:00");
  });

  it("ofrece hoy y los días de la ventana", () => {
    expect(bookingDays(now, rules, TZ)).toEqual(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]);
  });

  it("ofrece duraciones de un bloque hasta el máximo", () => {
    const options = durationOptions(rules);
    expect(options[0]).toBe(30);
    expect(options.at(-1)).toBe(480);
    expect(options).toHaveLength(16);
  });
});

describe("activeNotices", () => {
  const notice = (id: string, over: Partial<ParkingNotice> = {}): ParkingNotice => ({
    id,
    enabled: true,
    icon: "info",
    title: id,
    message: id,
    ...over,
  });
  const notices = [
    notice("multa"),
    notice("suspendida", { enabled: false }),
    notice("tarjeta", { feature: "parkingPassCard" }),
  ];
  const ids = (parkingPassCard: boolean) =>
    activeNotices(notices, { parkingPassCard } as Record<FeatureKey, boolean>).map(({ id }) => id);

  it("muestra la norma de una sección solo si está encendida", () => {
    expect(ids(true)).toEqual(["multa", "tarjeta"]);
    expect(ids(false)).toEqual(["multa"]);
  });
});

describe("reservedLaterToday", () => {
  // * Hoy en Santiago: las 17:00Z son las 14:00.
  const later = (spotId: string, start = "2026-12-01T17:00:00Z", end = "2026-12-01T22:00:00Z") =>
    reservation(spotId, "casa-1", start, end);
  const text = (...slots: ParkingReservation[]) => reservedLaterToday(slots, now, TZ);

  it("dice cuántos y el horario si es el mismo", () => {
    expect(text(later("1"), later("2"))).toBe("Hoy: 2 reservados de 14:00 a 19:00");
    expect(text(later("1"))).toBe("Hoy: 1 reservado de 14:00 a 19:00");
  });

  it("con horarios distintos, desde la primera", () => {
    expect(text(later("1", "2026-12-01T20:00:00Z"), later("2"), later("3"))).toBe("Hoy: 3 reservados desde las 14:00");
  });

  it("cuenta una vez el estacionamiento con dos reservas", () => {
    const evening = later("1", "2026-12-01T22:00:00Z", "2026-12-01T23:00:00Z");
    expect(text(later("1"), evening)).toBe("Hoy: 1 reservado desde las 14:00");
  });

  it("no cuenta las en curso, las canceladas ni las de otro día", () => {
    const ongoing = later("1", "2026-12-01T15:00:00Z");
    const cancelled = { ...later("2"), cancelledAt: now.toISOString() };
    // * El día es el local: las 02:30Z del día 2 aún son hoy en Santiago y las 03:30Z, mañana.
    const tomorrow = later("3", "2026-12-02T03:30:00Z", "2026-12-02T05:00:00Z");
    expect(text(ongoing, cancelled, tomorrow)).toBeUndefined();
    expect(text(later("3", "2026-12-02T02:30:00Z", "2026-12-02T04:00:00Z"))).toBe("Hoy: 1 reservado de 23:30 a 01:00");
  });
});
