import { describe, expect, it } from "vitest";
import { defaultRetention, parseRetention, retentionChanges } from "./retention";

const form = (values: Record<string, string>) => (key: string) => values[key] ?? null;

describe("parseRetention", () => {
  it("acepta las opciones", () => {
    const result = parseRetention(
      form({
        visitors: "12",
        frequentVisitors: "18",
        reservations: "24",
        audit: "18",
        inactivePeople: "36",
        maintenancePhotos: "12",
        pets: "12",
        parcels: "6",
        announcements: "12",
        logbook: "24",
        certificates: "12",
        notifications: "3",
      }),
    );
    expect(result).toEqual({
      ok: true,
      settings: {
        visitors: 12,
        frequentVisitors: 18,
        reservations: 24,
        audit: 18,
        inactivePeople: 36,
        maintenancePhotos: 12,
        pets: 12,
        parcels: 6,
        announcements: 12,
        logbook: 24,
        certificates: 12,
        notifications: 3,
      },
    });
  });

  it("las notificaciones y las encomiendas tienen opciones más cortas (3, 6 o 12 meses)", () => {
    const all = {
      visitors: "18",
      frequentVisitors: "18",
      reservations: "18",
      audit: "24",
      inactivePeople: "24",
      maintenancePhotos: "12",
      pets: "12",
      parcels: "6",
      announcements: "12",
      logbook: "24",
      certificates: "12",
    };
    expect(parseRetention(form({ ...all, notifications: "6" })).ok).toBe(true);
    expect(parseRetention(form({ ...all, notifications: "18" }))).toEqual({
      ok: false,
      message: 'Elige un plazo para "Notificaciones": 3, 6, 12 meses.',
    });
    expect(parseRetention(form({ ...all, parcels: "24", notifications: "6" })).ok).toBe(false);
    expect(parseRetention(form({ ...all, visitors: "6", notifications: "6" })).ok).toBe(false);
  });

  it("rechaza un plazo fuera de las opciones o vacío", () => {
    expect(parseRetention(form({ visitors: "6", frequentVisitors: "18", reservations: "18", audit: "18" }))).toEqual({
      ok: false,
      message: 'Elige un plazo para "Registro de visitas": 12, 18, 24, 36 meses.',
    });
    expect(parseRetention(form({ visitors: "12" })).ok).toBe(false);
  });
});

describe("retentionChanges", () => {
  it("nombra solo los plazos que cambiaron", () => {
    const before = defaultRetention();
    expect(retentionChanges(before, { ...before, audit: 36 })).toEqual(["Auditoría: 36 meses"]);
    expect(retentionChanges(before, before)).toEqual([]);
  });

  it("parte en 18 meses, 24 la auditoría y las personas dadas de baja, 12 las fotos de mantención y 6 las encomiendas", () => {
    expect(defaultRetention()).toEqual({
      reservations: 18,
      visitors: 18,
      frequentVisitors: 18,
      audit: 24,
      inactivePeople: 24,
      maintenancePhotos: 12,
      pets: 12,
      parcels: 6,
      announcements: 12,
      logbook: 24,
      certificates: 12,
      notifications: 6,
    });
  });
});
