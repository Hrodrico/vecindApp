import { describe, expect, it } from "vitest";
import {
  canViewIndicator,
  canViewSnapshot,
  highlights,
  indicatorMonths,
  indicatorsCsv,
  monthLabel,
  monthOf,
  favoriteKey,
  isFavoriteKey,
  monthlyValues,
  occupancy,
  percentChange,
  resolvedWithinDue,
  topUnits,
  totalsByDimension,
  type IndicatorRow,
} from "./indicators";

const tz = "America/Santiago";
const row = (month: string, metric: IndicatorRow["metric"], value: number, dimension = ""): IndicatorRow => ({
  month,
  metric,
  dimension,
  value,
});

describe("quién ve cada indicador", () => {
  it("la vecina ve solo estacionamientos y solicitudes, sin costos ni lo de la administración", () => {
    const resident = { role: "resident" as const };
    expect(canViewIndicator(resident, "parking.reservations")).toBe(true);
    expect(canViewIndicator(resident, "maintenance.reported")).toBe(true);
    expect(canViewIndicator(resident, "maintenance.cost")).toBe(false);
    expect(canViewIndicator(resident, "parking.staff_cancelled")).toBe(false);
    expect(canViewIndicator(resident, "visitors.entries")).toBe(false);
    expect(canViewSnapshot(resident)).toBe(false);
  });

  it("el comité ve todo en totales; costos y reclamos solo con sus permisos", () => {
    const committee = { role: "committee" as const, committeeGrants: [] };
    expect(canViewIndicator(committee, "visitors.entries")).toBe(true);
    expect(canViewIndicator(committee, "maintenance.cost")).toBe(false);
    expect(canViewIndicator(committee, "logbook.complaints")).toBe(false);
    expect(canViewIndicator(committee, "logbook.novelties")).toBe(true);
    expect(canViewIndicator(committee, "concierge.unidentified")).toBe(false);
    expect(canViewSnapshot(committee)).toBe(true);
    const enabled = {
      role: "committee" as const,
      committeeGrants: ["committeeMaintenance", "committeeLogbook"] as const,
    };
    expect(canViewIndicator({ ...enabled, committeeGrants: [...enabled.committeeGrants] }, "maintenance.cost")).toBe(
      true,
    );
    expect(canViewIndicator({ ...enabled, committeeGrants: [...enabled.committeeGrants] }, "logbook.complaints")).toBe(
      true,
    );
  });

  it("un integrante del comité bloqueado vale como vecino", () => {
    const blocked = { role: "committee" as const, committeeGrants: [], blocked: true };
    expect(canViewIndicator(blocked, "visitors.entries")).toBe(false);
    expect(canViewIndicator(blocked, "parking.reservations")).toBe(true);
    expect(canViewSnapshot(blocked)).toBe(false);
  });

  it("la administración ve todo y la conserjería nada", () => {
    expect(canViewIndicator({ role: "admin" }, "concierge.unidentified")).toBe(true);
    expect(canViewIndicator({ role: "superadmin" }, "maintenance.cost")).toBe(true);
    expect(canViewIndicator({ role: "concierge" }, "parking.reservations")).toBe(false);
    expect(canViewSnapshot({ role: "concierge" })).toBe(false);
  });
});

describe("meses", () => {
  it("los últimos 12, del más antiguo al actual, en la zona del condominio", () => {
    // * 1 de enero a las 01:00 en UTC sigue siendo diciembre en Santiago.
    const months = indicatorMonths(new Date("2027-01-01T01:00:00Z"), tz);
    expect(months).toHaveLength(12);
    expect(months[0]).toBe("2026-01-01");
    expect(months[11]).toBe("2026-12-01");
  });

  it("los nombra en español", () => {
    expect(monthLabel("2026-12-01", "es-CL")).toBe("dic");
    expect(monthLabel("2026-12-01", "es-CL", "long")).toBe("diciembre 2026");
  });
});

describe("series y totales", () => {
  const months = ["2026-10-01", "2026-11-01", "2026-12-01"];
  const rows = [
    row("2026-10-01", "maintenance.reported", 2, "lighting"),
    row("2026-11-01", "maintenance.reported", 3, "lighting"),
    row("2026-11-01", "maintenance.reported", 1, "gates"),
    row("2025-01-01", "maintenance.reported", 9, "gates"),
  ];

  it("suma cada mes y deja en 0 los meses sin filas", () => {
    expect(monthlyValues(rows, "maintenance.reported", months)).toEqual([2, 4, 0]);
    expect(monthlyValues(rows, "maintenance.reported", months, "gates")).toEqual([0, 1, 0]);
  });

  it("suma por dimensión solo en los meses pedidos", () => {
    expect(totalsByDimension(rows, "maintenance.reported", months)).toEqual([
      { dimension: "lighting", value: 5 },
      { dimension: "gates", value: 1 },
    ]);
  });

  it("la variación no se calcula sin base", () => {
    expect(percentChange(12, 10)).toBe(20);
    expect(percentChange(5, 0)).toBeNull();
  });
});

describe("ocupación", () => {
  it("usa todo el mes en uno cerrado", () => {
    // * 2 estacionamientos, 30 días: 86.400 minutos; 8.640 reservados son el 10 %.
    expect(occupancy(8640, "2026-11-01", 2, new Date("2026-12-20T15:00:00Z"), tz)).toBe(10);
  });

  it("y solo hasta hoy en el mes en curso", () => {
    // * Al 10 de diciembre: 10 días de 2 estacionamientos.
    expect(occupancy(2880, "2026-12-01", 2, new Date("2026-12-10T15:00:00Z"), tz)).toBe(10);
  });

  it("sin estacionamientos no hay porcentaje", () => {
    expect(occupancy(100, "2026-12-01", 0, new Date("2026-12-10T15:00:00Z"), tz)).toBeNull();
  });
});

describe("solicitudes dentro del plazo", () => {
  it("compara las horas de cada una con el plazo de su prioridad", () => {
    const rows = [
      row("2026-11-01", "maintenance.resolved_hours", 1, "urgent:24"),
      row("2026-11-01", "maintenance.resolved_hours", 1, "urgent:72"),
      row("2026-11-01", "maintenance.resolved_hours", 2, "normal:96"),
    ];
    const result = resolvedWithinDue(rows, "2026-11-01", { urgent: 48, normal: 168 });
    expect(result.onTime).toBe(3);
    expect(result.total).toBe(4);
    expect(result.percent).toBe(75);
    expect(result.averageDays).toBe(3);
  });

  it("sin resueltas no hay porcentaje ni promedio", () => {
    expect(resolvedWithinDue([], "2026-11-01", { urgent: 48 })).toEqual({
      onTime: 0,
      total: 0,
      percent: null,
      averageDays: null,
    });
  });
});

describe("lo que cambió", () => {
  const months = ["2026-10-01", "2026-11-01", "2026-12-01"];
  const names = { "parking.reservations": "las reservas", "maintenance.reported": "las solicitudes" } as const;

  it("compara el último mes cerrado con el anterior, el cambio más grande primero", () => {
    const rows = [
      row("2026-10-01", "parking.reservations", 20),
      row("2026-11-01", "parking.reservations", 25),
      row("2026-10-01", "maintenance.reported", 10),
      row("2026-11-01", "maintenance.reported", 5),
      // * El mes en curso no cuenta: aún no termina.
      row("2026-12-01", "parking.reservations", 1),
    ];
    expect(highlights(rows, months, "es-CL", names).map((item) => item.text)).toEqual([
      "En noviembre, las solicitudes bajaron 50 % respecto de octubre (5 contra 10).",
      "En noviembre, las reservas subieron 25 % respecto de octubre (25 contra 20).",
    ]);
  });

  it("ignora los cambios chicos y los de números muy bajos", () => {
    const rows = [
      row("2026-10-01", "parking.reservations", 100),
      row("2026-11-01", "parking.reservations", 105),
      row("2026-10-01", "maintenance.reported", 1),
      row("2026-11-01", "maintenance.reported", 3),
    ];
    expect(highlights(rows, months, "es-CL", names)).toEqual([]);
  });
});

describe("CSV", () => {
  it("una fila por indicador, una columna por mes, con punto y coma y BOM", () => {
    const csv = indicatorsCsv(
      [row("2026-11-01", "parking.reservations", 4), row("2026-12-01", "parking.reservations", 2)],
      [{ metric: "parking.reservations", dimension: "" }],
      ["2026-11-01", "2026-12-01"],
      "es-CL",
      () => "Reservas; estacionamientos",
    );
    expect(csv).toBe('\uFEFFIndicador;noviembre 2026;diciembre 2026\r\n"Reservas; estacionamientos";4;2\r\n');
  });

  it("un indicador sin registros va en cero", () => {
    const csv = indicatorsCsv(
      [row("2026-11-01", "parking.reservations", 4)],
      [
        { metric: "parking.reservations", dimension: "" },
        { metric: "parking.staff_cancelled", dimension: "" },
      ],
      ["2026-11-01", "2026-12-01"],
      "es-CL",
      (metric) => metric,
    );
    expect(csv).toContain("parking.reservations;4;0");
    expect(csv).toContain("parking.staff_cancelled;0;0");
  });
});

describe("clave de un favorito", () => {
  it("es área:indicador, con la misma regla que la base", () => {
    expect(favoriteKey("tu-vivienda", "own.parcels")).toBe("tu-vivienda:own.parcels");
    expect(isFavoriteKey("solicitudes:reportadas")).toBe(true);
    expect(isFavoriteKey("No Vale")).toBe(false);
    expect(isFavoriteKey(null)).toBe(false);
  });
});

describe("mes de un instante", () => {
  it("usa la zona del condominio: la medianoche del 1 en Chile sigue siendo el mes anterior en UTC", () => {
    expect(monthOf("2026-12-01T02:00:00Z", tz)).toBe("2026-11-01");
    expect(monthOf("2026-12-01T12:00:00Z", tz)).toBe("2026-12-01");
  });
});

describe("viviendas con más uso", () => {
  it("suma los meses pedidos y ordena de mayor a menor", () => {
    const units = [
      { month: "2026-11-01", unitId: "a", metric: "parking.reservations" as const, value: 2 },
      { month: "2026-12-01", unitId: "a", metric: "parking.reservations" as const, value: 1 },
      { month: "2026-12-01", unitId: "b", metric: "parking.reservations" as const, value: 5 },
      { month: "2025-01-01", unitId: "c", metric: "parking.reservations" as const, value: 50 },
    ];
    expect(topUnits(units, "parking.reservations", ["2026-11-01", "2026-12-01"])).toEqual([
      { unitId: "b", value: 5 },
      { unitId: "a", value: 3 },
    ]);
  });
});
