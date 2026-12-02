import { describe, expect, it } from "vitest";
import { buildNavigation, isActiveHref } from "./navigation";

describe("buildNavigation", () => {
  it("incluye el inicio y los módulos activos con su etiqueta", () => {
    const items = buildNavigation({
      modules: { parking: true, wall: true, visitors: true, community: true, maintenance: true },
      labels: {
        parking: "Parking visitas",
        wall: "Muro",
        visitors: "Visitas",
        community: "Vecinos",
        maintenance: "Mantención",
      },
    });
    expect(items.map((item) => item.label)).toEqual([
      "Inicio",
      "Visitas",
      "Parking visitas",
      "Muro",
      "Mantención",
      "Vecinos",
    ]);
  });

  it("omite los módulos desactivados", () => {
    const items = buildNavigation({
      modules: { parking: false, wall: false, visitors: false, community: false, maintenance: false },
      labels: {
        parking: "Parking",
        wall: "Muro",
        visitors: "Visitas",
        community: "Comunidad",
        maintenance: "Mantención",
      },
    });
    expect(items.map((item) => item.href)).toEqual(["/"]);
  });

  it("agrega la administración solo cuando se pide", () => {
    const config = {
      modules: { parking: true, wall: false, visitors: false, community: false, maintenance: false },
      labels: {
        parking: "Parking",
        wall: "Muro",
        visitors: "Visitas",
        community: "Comunidad",
        maintenance: "Mantención",
      },
    };
    expect(buildNavigation(config).map((item) => item.href)).not.toContain("/administracion");
    expect(buildNavigation(config, { admin: true }).at(-1)?.href).toBe("/administracion");
  });
});

describe("buildNavigation con destinos por perfil", () => {
  it("lleva un módulo a otro destino sin cambiar su nombre", () => {
    const config = {
      modules: { parking: true, wall: false, visitors: false, community: false, maintenance: false },
      labels: {
        parking: "Parking",
        wall: "Muro",
        visitors: "Visitas",
        community: "Comunidad",
        maintenance: "Mantención",
      },
    };
    const items = buildNavigation(config, { hrefs: { parking: "/estacionamientos/ocupacion" } });
    expect(items[1]).toMatchObject({ href: "/estacionamientos/ocupacion", label: "Parking" });
  });
});

describe("isActiveHref", () => {
  it("activa el inicio solo en /", () => {
    expect(isActiveHref("/", "/")).toBe(true);
    expect(isActiveHref("/", "/estacionamientos")).toBe(false);
  });

  it("activa un módulo en su ruta y subrutas", () => {
    expect(isActiveHref("/estacionamientos", "/estacionamientos")).toBe(true);
    expect(isActiveHref("/estacionamientos", "/estacionamientos/historial")).toBe(true);
    expect(isActiveHref("/estacionamientos", "/estacionamientos-x")).toBe(false);
  });
});
