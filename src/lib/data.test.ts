import { beforeEach, describe, expect, it } from "vitest";
import { activeSite } from "@/sites";
import {
  cancelParkingReservation,
  getEnabledModules,
  getParkingReservations,
  reserveParkingSpot,
  resetStoreForTests,
  setToggleEnabled,
  getEnabledFeatures,
} from "./data";

// * Datos del condominio activo: el test pasa con cualquier SITE_ID.
const { spots } = activeSite.config.parking;
const spot = spots.find((s) => !s.accessible) ?? spots[0];
const [unitA, unitB] = activeSite.demo.units;
const now = new Date("2026-12-01T15:10:00Z");

function reserve(unitId: string, startsAt: string, endsAt: string) {
  return reserveParkingSpot(
    { spotId: spot.id, unitId, residentId: "r", startsAt: new Date(startsAt), endsAt: new Date(endsAt), acceptsAccessibleTerms: true },
    now,
  );
}

beforeEach(() => resetStoreForTests());

describe("reserveParkingSpot", () => {
  it("guarda una reserva válida y la devuelve en las vigentes", async () => {
    const result = await reserve(unitA.id, "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z");
    expect(result.ok).toBe(true);
    expect(await getParkingReservations({ from: now })).toHaveLength(1);
  });

  it("no guarda una reserva que choca con otra", async () => {
    await reserve(unitA.id, "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z");
    // * Misma hora de inicio: alineada con cualquier tamaño de bloque de la config.
    const result = await reserve(unitB.id, "2026-12-01T16:00:00Z", "2026-12-01T18:00:00Z");
    expect(result).toMatchObject({ ok: false, error: { code: "spot-taken" } });
    expect(await getParkingReservations({ from: now })).toHaveLength(1);
  });
});

describe("getParkingReservations", () => {
  it("filtra por vivienda", async () => {
    await reserve(unitA.id, "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z");
    await reserve(unitB.id, "2026-12-01T18:00:00Z", "2026-12-01T19:00:00Z");
    expect(await getParkingReservations({ from: now, unitId: unitB.id })).toHaveLength(1);
  });
});

describe("cancelParkingReservation", () => {
  it("anula una reserva futura de la propia vivienda", async () => {
    const result = await reserve(unitA.id, "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z");
    if (!result.ok) throw new Error("la reserva debía ser válida");
    expect(await cancelParkingReservation(result.reservation.id, unitA.id, now)).toBe(true);
    expect(await getParkingReservations({ from: now })).toHaveLength(0);
  });

  it("libera desde ahora una reserva en curso", async () => {
    const result = await reserve(unitA.id, "2026-12-01T15:00:00Z", "2026-12-01T17:00:00Z");
    if (!result.ok) throw new Error("la reserva debía ser válida");
    await cancelParkingReservation(result.reservation.id, unitA.id, now);
    expect(result.reservation.endsAt).toBe(now.toISOString());
  });

  it("no permite cancelar reservas de otra vivienda", async () => {
    const result = await reserve(unitA.id, "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z");
    if (!result.ok) throw new Error("la reserva debía ser válida");
    expect(await cancelParkingReservation(result.reservation.id, unitB.id, now)).toBe(false);
    expect(await getParkingReservations({ from: now })).toHaveLength(1);
  });
});

describe("módulos", () => {
  const { modules } = activeSite.config;

  it("parten encendidos según los contratados en la config", async () => {
    expect(await getEnabledModules()).toEqual(modules);
  });

  it.runIf(modules.parking)("se apagan y se vuelven a encender sin perder las reservas", async () => {
    await reserve(unitA.id, "2026-12-01T16:00:00Z", "2026-12-01T17:00:00Z");
    await setToggleEnabled("parking", false);
    expect((await getEnabledModules()).parking).toBe(false);

    await setToggleEnabled("parking", true);
    expect((await getEnabledModules()).parking).toBe(true);
    expect(await getParkingReservations({ from: now })).toHaveLength(1);
  });

  it.runIf(modules.community)("apagar Comunidad apaga sus secciones y al encenderla vuelven", async () => {
    await setToggleEnabled("community", false);
    expect(Object.values(await getEnabledFeatures()).every((on) => !on)).toBe(true);
    await setToggleEnabled("community", true);
    expect(await getEnabledFeatures()).toEqual(activeSite.config.features);
  });
});
