import { describe, expect, it } from "vitest";
import { demoIndicators } from "@/lib/store/demo-indicators";
import { canViewIndicator, canViewSnapshot, indicatorMonths, type IndicatorData } from "@/lib/indicators";
import type { Actor } from "@/lib/roles";
import type { ModuleKey } from "@/types/site";
import {
  csvKeys,
  csvLabel,
  favoriteCatalog,
  favoriteViews,
  indicatorHighlights,
  indicatorSections,
  type IndicatorContext,
} from "./view";

const now = new Date("2026-12-20T15:00:00Z");
const timeZone = "America/Santiago";
const allModules = Object.fromEntries(
  [
    "parking",
    "wall",
    "visitors",
    "community",
    "maintenance",
    "pets",
    "parcels",
    "announcements",
    "logbook",
    "indicators",
  ].map((key) => [key, true]),
) as Record<ModuleKey, boolean>;
const categories = [
  { id: "lighting", label: "Iluminación" },
  { id: "gates", label: "Portones" },
];
const [lastMonth, thisMonth] = indicatorMonths(now, timeZone, 2);
const full = demoIndicators({
  now,
  timeZone,
  unitIds: ["u1", "u2", "u3", "u4"],
  categories: ["lighting", "gates"],
  concierges: [
    { month: lastMonth, conciergeId: "c1", name: "Rosa María Pérez Soto", shifts: 14, minutes: 10_080 },
    { month: lastMonth, conciergeId: "c2", name: "Luis Soto", shifts: 8, minutes: 5_400 },
    { month: thisMonth, conciergeId: "c1", name: "Rosa María Pérez Soto", shifts: 7, minutes: 4_800 },
    { month: thisMonth, conciergeId: "c2", name: "Luis Soto", shifts: 5, minutes: 3_600 },
  ],
});

/** Lo que entrega la base a cada perfil (como getIndicators() del modo demo). */
function dataFor(actor: Actor & { blocked?: boolean }): IndicatorData {
  const detail = actor.role === "admin" || actor.role === "superadmin";
  return {
    rows: full.rows.filter((row) => canViewIndicator(actor, row.metric)),
    snapshot: canViewSnapshot(actor) ? full.snapshot : [],
    units: detail ? full.units : [],
    detailFrom: detail ? full.detailFrom : {},
    concierges: detail ? full.concierges : [],
    mine: [],
  };
}

function context(actor: Actor & { blocked?: boolean }, overrides: Partial<IndicatorContext> = {}): IndicatorContext {
  return {
    actor,
    now,
    locale: "es-CL",
    timeZone,
    months: indicatorMonths(now, timeZone),
    modules: allModules,
    conciergeShift: true,
    spotCount: 13,
    dueHours: { urgent: 48, normal: 168 },
    categories,
    unitLabels: new Map([["u1", "Casa 1"]]),
    ...overrides,
  };
}

const sectionIds = (actor: Actor & { blocked?: boolean }, overrides?: Partial<IndicatorContext>) =>
  indicatorSections(dataFor(actor), context(actor, overrides)).map((section) => section.id);

describe("secciones por perfil", () => {
  it("la vecina ve solo estacionamientos y solicitudes, sin el detalle por vivienda", () => {
    const resident = { role: "resident" as const };
    expect(sectionIds(resident)).toEqual(["estacionamientos", "solicitudes"]);
    const sections = indicatorSections(dataFor(resident), context(resident));
    expect(sections.flatMap((section) => section.rankings)).toEqual([]);
    expect(sections.flatMap((section) => section.charts.map((chart) => chart.id))).not.toContain("costo");
  });

  it("el comité ve todo en totales, sin la caseta sin identificar ni el detalle por vivienda", () => {
    const committee = { role: "committee" as const, committeeGrants: [] };
    expect(sectionIds(committee)).toEqual(["estacionamientos", "solicitudes", "visitas", "libro-avisos", "comunidad"]);
    const sections = indicatorSections(dataFor(committee), context(committee));
    expect(sections.flatMap((section) => section.rankings)).toEqual([]);
    const libro = sections.find((section) => section.id === "libro-avisos");
    expect(libro?.charts.map((chart) => chart.id)).toEqual(["novedades", "avisos"]);
  });

  it("la administración ve todo, con las viviendas que más usan", () => {
    const admin = { role: "admin" as const };
    expect(sectionIds(admin)).toEqual([
      "estacionamientos",
      "solicitudes",
      "visitas",
      "libro-avisos",
      "comunidad",
      "caseta",
    ]);
    const parking = indicatorSections(dataFor(admin), context(admin)).find(
      (section) => section.id === "estacionamientos",
    );
    expect(parking?.rankings[0].rows.length).toBeGreaterThan(0);
  });

  it("sin el conserje de turno no hay sección de la caseta, y un módulo apagado no se muestra", () => {
    const admin = { role: "admin" as const };
    expect(sectionIds(admin, { conciergeShift: false })).not.toContain("caseta");
    expect(sectionIds(admin, { modules: { ...allModules, parking: false } })).not.toContain("estacionamientos");
  });

  it("un área sin movimiento en los 12 meses no se muestra, ni en cero ni sin registros", () => {
    const admin = { role: "admin" as const };
    const data = dataFor(admin);
    const quiet = (row: { metric: string }) =>
      row.metric.startsWith("logbook.") || row.metric.startsWith("announcements.");
    const withoutRows = { ...data, rows: data.rows.filter((row) => !quiet(row)) };
    const inZero = { ...data, rows: data.rows.map((row) => (quiet(row) ? { ...row, value: 0 } : row)) };
    const ids = (input: IndicatorData) => indicatorSections(input, context(admin)).map((section) => section.id);
    expect(ids(data)).toContain("libro-avisos");
    expect(ids(withoutRows)).not.toContain("libro-avisos");
    expect(ids(inZero)).not.toContain("libro-avisos");
    expect(ids(inZero)).toContain("estacionamientos");
    expect(ids({ rows: [], snapshot: [], units: [], detailFrom: {}, concierges: [], mine: [] })).toEqual(["caseta"]);
  });

  it("la caseta se muestra siempre a quien la ve, también en 0 %", () => {
    const admin = { role: "admin" as const };
    const data = dataFor(admin);
    const rows = data.rows.filter((row) => row.metric !== "concierge.unidentified");
    expect(sectionIds(admin)).toContain("caseta");
    expect(indicatorSections({ ...data, rows }, context(admin)).map((section) => section.id)).toContain("caseta");
    expect(sectionIds({ role: "committee" as const })).not.toContain("caseta");
  });

  it("la administración ve las horas por conserje del mes cerrado y del en curso, de más a menos", () => {
    const admin = { role: "admin" as const };
    const booth = indicatorSections(dataFor(admin), context(admin)).find((section) => section.id === "caseta");
    expect(booth?.breakdowns.map((item) => item.title)).toEqual([
      "Horas por conserje en noviembre",
      "Horas por conserje este mes",
    ]);
    const [closed] = booth?.breakdowns ?? [];
    expect(closed.items[0].label).toBe("Rosa Pérez");
    expect(closed.items[0].display).toMatch(/^[\d,.]+ h · 14 turnos$/);
    expect(closed.items[0].value).toBeGreaterThan(closed.items[1].value);
  });

  it("el super administrador también las ve; nadie más ve la caseta", () => {
    const superadmin = { role: "superadmin" as const };
    const booth = indicatorSections(dataFor(superadmin), context(superadmin)).find(
      (section) => section.id === "caseta",
    );
    expect(booth?.breakdowns).toHaveLength(2);
  });

  it("la nota del detalle por vivienda aparece cuando el plazo de conservación borró meses", () => {
    const admin = { role: "admin" as const };
    const visits = indicatorSections(dataFor(admin), context(admin)).find((section) => section.id === "visitas");
    const parcels = visits?.rankings.find((item) => item.id === "viviendas-encomiendas");
    expect(parcels?.note).toMatch(/^Detalle por vivienda desde julio 2026/);
    expect(visits?.rankings.find((item) => item.id === "viviendas-visitas")?.note).toBeUndefined();
  });
});

describe("cada gráfico", () => {
  it("tiene los 12 meses y una frase con el mes en curso", () => {
    const admin = { role: "admin" as const };
    const chart = indicatorSections(dataFor(admin), context(admin))[0].charts[0];
    expect(chart.points).toHaveLength(12);
    expect(chart.summary).toMatch(/^Este mes: [\d.]+ \(noviembre: [\d.]+\)\.$/);
  });
});

describe("lo que cambió", () => {
  it("solo habla de lo que el perfil ve", () => {
    const resident = { role: "resident" as const };
    const texts = indicatorHighlights(dataFor(resident), context(resident));
    expect(texts.every((text) => /reservas|solicitudes/.test(text))).toBe(true);
  });
});

describe("tu vivienda", () => {
  const resident = { role: "resident" as const };
  const [previous, current] = indicatorMonths(now, timeZone).slice(-2);
  const mine = [
    { month: current, metric: "unit.visits" as const, value: 12 },
    { month: previous, metric: "unit.visits" as const, value: 9 },
    { month: current, metric: "unit.parking_minutes" as const, value: 150 },
    { month: current, metric: "own.parcels" as const, value: 30 },
  ];
  const section = (input = mine, overrides?: Partial<IndicatorContext>) =>
    indicatorSections({ ...dataFor(resident), mine: input }, context(resident, overrides)).find(
      (item) => item.id === "tu-vivienda",
    );

  it("va primero, con este mes y el anterior debajo", () => {
    const ids = indicatorSections({ ...dataFor(resident), mine }, context(resident)).map((item) => item.id);
    expect(ids[0]).toBe("tu-vivienda");
    const visits = section()?.stats.find((stat) => stat.label === "Visitas de tu vivienda");
    expect(visits).toEqual({ id: "unit.visits", label: "Visitas de tu vivienda", value: "12", detail: "Noviembre: 9" });
    expect(section()?.stats.find((stat) => stat.label === "Horas reservadas")?.value).toBe("2,5 h");
    expect(section()?.stats.find((stat) => stat.label === "Tus encomiendas")?.value).toBe("30");
  });

  it("no se muestra sin nada en los dos meses, y un módulo apagado no sale", () => {
    expect(section([])).toBeUndefined();
    const labels = section(mine, { modules: { ...allModules, parcels: false } })?.stats.map((stat) => stat.label);
    expect(labels).not.toContain("Tus encomiendas");
    expect(labels).toContain("Visitas de tu vivienda");
  });
});

describe("favoritos", () => {
  const admin = { role: "admin" as const };
  const sections = indicatorSections(dataFor(admin), context(admin));

  it("cada gráfico, reparto y número tiene su clave, sin repetir", () => {
    const count = sections.reduce(
      (total, section) => total + section.stats.length + section.charts.length + section.breakdowns.length,
      0,
    );
    expect(favoriteCatalog(sections).size).toBe(count);
  });

  it("muestra el mes en curso con el anterior, en el orden marcado y sin lo que ya no ve", () => {
    const views = favoriteViews(sections, ["solicitudes:categorias", "visitas:no-existe", "estacionamientos:reservas"]);
    expect(views.map((item) => item.key)).toEqual(["solicitudes:categorias", "estacionamientos:reservas"]);
    const [donut, chart] = views;
    expect(donut.value).toMatch(/^[\d.]+$/);
    expect(chart.area).toBe("Estacionamientos de visitas");
    expect(chart.detail).toMatch(/^noviembre: /);
    expect(chart.bars).toHaveLength(12);
    expect(chart.href).toBe("/indicadores#estacionamientos--reservas");
  });

  it("un favorito de un área que el perfil no ve no se muestra", () => {
    const resident = { role: "resident" as const };
    const own = indicatorSections(dataFor(resident), context(resident));
    expect(favoriteViews(own, ["caseta:sin-identificar"])).toEqual([]);
  });
});

describe("filas del CSV", () => {
  const admin = { role: "admin" as const };
  const quiet = (row: { metric: string }) =>
    row.metric.startsWith("logbook.") || row.metric.startsWith("announcements.");
  const has = (keys: { metric: string; dimension: string }[], metric: string, dimension = "") =>
    keys.some((key) => key.metric === metric && key.dimension === dimension);

  it("un área sin movimiento no sale", () => {
    const data = dataFor(admin);
    const keys = csvKeys({ ...data, rows: data.rows.filter((row) => !quiet(row)) }, context(admin));
    expect(keys.some((key) => quiet(key))).toBe(false);
    expect(has(keys, "parking.reservations")).toBe(true);
  });

  it("en un área con movimiento salen todos sus indicadores y opciones, también en cero", () => {
    const data = dataFor(admin);
    const rows = data.rows.filter(
      (row) =>
        row.metric !== "logbook.complaints" && !(row.metric === "maintenance.reported" && row.dimension === "gates"),
    );
    const keys = csvKeys({ ...data, rows }, context(admin));
    expect(has(keys, "logbook.complaints")).toBe(true);
    expect(has(keys, "maintenance.reported", "gates")).toBe(true);
    expect(has(keys, "parking.by_weekday", "7")).toBe(true);
  });

  it("un módulo apagado no sale aunque su área se muestre", () => {
    const keys = csvKeys(dataFor(admin), context(admin, { modules: { ...allModules, parcels: false } }));
    expect(keys.some((key) => key.metric.startsWith("parcels."))).toBe(false);
    expect(has(keys, "visitors.entries", "visit")).toBe(true);
  });
});

describe("nombres del CSV", () => {
  it("usa el nombre de la categoría y del tipo", () => {
    expect(csvLabel("maintenance.reported", "lighting", { categories })).toBe("Solicitudes: reportadas (Iluminación)");
    expect(csvLabel("visitors.entries", "delivery", { categories })).toBe("Visitas: ingresos (Repartidor)");
    expect(csvLabel("parking.reservations", "", { categories })).toBe("Estacionamientos: reservas");
  });
});

describe("gráficos", () => {
  const admin = { role: "admin" as const };
  const sections = () => indicatorSections(dataFor(admin), context(admin));

  it("cada barra trae su cambio contra el mes anterior, y el mes en curso no se compara", () => {
    const points = sections()[0].charts.find((chart) => chart.id === "reservas")?.points ?? [];
    expect(points[0].change).toBeUndefined();
    expect(points.at(-1)?.change).toBe("Mes en curso");
    expect(points[5].change).toMatch(/^([+−]\d+ % vs |Igual que )[a-z]+$/);
  });

  it("un porcentaje cambia en puntos, no en %", () => {
    const points = sections()[0].charts.find((chart) => chart.id === "ocupacion")?.points ?? [];
    expect(points[5].change).toMatch(/^([+−]\d+ puntos? vs |Igual que )[a-z]+$/);
  });

  it("los repartos de pocas partes van en anillo, con las menores juntas en Otras", () => {
    const donuts = sections()
      .flatMap((section) => section.breakdowns)
      .filter((breakdown) => breakdown.donut)
      .map((breakdown) => breakdown.id);
    expect(donuts).toEqual(["categorias", "tipos", "tipos-avisos", "mascotas"]);
    const many = indicatorSections(
      {
        ...dataFor(admin),
        snapshot: ["dog", "cat", "hamster", "rabbit", "turtle", "ferret"].map((species, index) => ({
          metric: "pets.by_species",
          dimension: species,
          value: 10 - index,
        })),
      },
      context(admin),
    )
      .flatMap((section) => section.breakdowns)
      .find((breakdown) => breakdown.id === "mascotas");
    expect(many?.items.map((item) => item.label).at(-1)).toBe("Otras");
    expect(many?.items).toHaveLength(5);
    expect(many?.items.at(-1)?.value).toBe(6 + 5);
    expect(many?.donut?.totalDisplay).toBe("45");
  });

  it("los días y las horas siguen en barras: tienen orden", () => {
    const bars = sections()[0]
      .breakdowns.filter((breakdown) => !breakdown.donut)
      .map((breakdown) => breakdown.id);
    expect(bars).toEqual(["dias", "horas"]);
  });
});
