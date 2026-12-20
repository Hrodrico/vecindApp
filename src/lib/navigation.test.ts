import { describe, expect, it } from "vitest";
import type { ResidentRole } from "@/types/content";
import {
  bottomNavigation,
  buildNavigation,
  isActiveHref,
  navAudience,
  splitNavigation,
  type NavItem,
} from "./navigation";

describe("buildNavigation", () => {
  it("incluye el inicio y los módulos activos con su etiqueta", () => {
    const items = buildNavigation({
      modules: {
        parking: true,
        wall: true,
        visitors: true,
        community: true,
        maintenance: true,
        pets: true,
        parcels: true,
        announcements: true,
        logbook: true,
        indicators: true,
      },
      labels: {
        parking: "Parking visitas",
        wall: "Muro",
        visitors: "Visitas",
        community: "Vecinos",
        maintenance: "Mantención",
        pets: "Mascotas",
        parcels: "Encomiendas",
        announcements: "Avisos",
        logbook: "Libro de novedades",
        indicators: "Indicadores",
      },
    });
    expect(items.map((item) => item.label)).toEqual([
      "Inicio",
      "Parking visitas",
      "Visitas",
      "Encomiendas",
      "Avisos",
      "Libro de novedades",
      "Mascotas",
      "Muro",
      "Mantención",
      "Vecinos",
      "Indicadores",
    ]);
  });

  it("ordena el menú según lo que más usa cada perfil, con Muro, Solicitudes y Comunidad, y al final Indicadores", () => {
    const config = {
      modules: {
        parking: true,
        wall: true,
        visitors: true,
        community: true,
        maintenance: true,
        pets: true,
        parcels: true,
        announcements: true,
        logbook: true,
        indicators: true,
      },
      labels: {
        parking: "Estacionamientos",
        wall: "Muro",
        visitors: "Visitas",
        community: "Comunidad",
        maintenance: "Solicitudes",
        pets: "Mascotas",
        parcels: "Encomiendas",
        announcements: "Avisos",
        logbook: "Libro",
        indicators: "Indicadores",
      },
    };
    const labels = (role: ResidentRole) =>
      buildNavigation(config, { audience: navAudience(role) }).map((item) => item.label);
    expect(labels("concierge")).toEqual([
      "Inicio",
      "Visitas",
      "Estacionamientos",
      "Encomiendas",
      "Libro",
      "Avisos",
      "Mascotas",
      "Muro",
      "Solicitudes",
      "Comunidad",
      "Indicadores",
    ]);
    expect(labels("admin")).toEqual([
      "Inicio",
      "Avisos",
      "Encomiendas",
      "Visitas",
      "Estacionamientos",
      "Libro",
      "Mascotas",
      "Muro",
      "Solicitudes",
      "Comunidad",
      "Indicadores",
    ]);
    expect(labels("superadmin")).toEqual(labels("admin"));
    expect(labels("committee")).toEqual(labels("resident"));
    expect(labels("events")).toEqual(labels("resident"));
    expect(labels("resident").slice(1, 3)).toEqual(["Estacionamientos", "Visitas"]);
    expect(labels("resident").at(-1)).toBe("Indicadores");
  });

  it("omite los módulos desactivados", () => {
    const items = buildNavigation({
      modules: {
        parking: false,
        wall: false,
        visitors: false,
        community: false,
        maintenance: false,
        pets: false,
        parcels: false,
        announcements: false,
        logbook: false,
        indicators: false,
      },
      labels: {
        parking: "Parking",
        wall: "Muro",
        visitors: "Visitas",
        community: "Comunidad",
        maintenance: "Mantención",
        pets: "Mascotas",
        parcels: "Encomiendas",
        announcements: "Avisos",
        logbook: "Libro de novedades",
        indicators: "Indicadores",
      },
    });
    expect(items.map((item) => item.href)).toEqual(["/"]);
  });

  it("agrega la administración solo cuando se pide", () => {
    const config = {
      modules: {
        parking: true,
        wall: false,
        visitors: false,
        community: false,
        maintenance: false,
        pets: false,
        parcels: false,
        announcements: false,
        logbook: false,
        indicators: false,
      },
      labels: {
        parking: "Parking",
        wall: "Muro",
        visitors: "Visitas",
        community: "Comunidad",
        maintenance: "Mantención",
        pets: "Mascotas",
        parcels: "Encomiendas",
        announcements: "Avisos",
        logbook: "Libro de novedades",
        indicators: "Indicadores",
      },
    };
    expect(buildNavigation(config).map((item) => item.href)).not.toContain("/administracion");
    expect(buildNavigation(config, { admin: true }).at(-1)?.href).toBe("/administracion");
  });
});

describe("buildNavigation con destinos por perfil", () => {
  it("lleva un módulo a otro destino sin cambiar su nombre", () => {
    const config = {
      modules: {
        parking: true,
        wall: false,
        visitors: false,
        community: false,
        maintenance: false,
        pets: false,
        parcels: false,
        announcements: false,
        logbook: false,
        indicators: false,
      },
      labels: {
        parking: "Parking",
        wall: "Muro",
        visitors: "Visitas",
        community: "Comunidad",
        maintenance: "Mantención",
        pets: "Mascotas",
        parcels: "Encomiendas",
        announcements: "Avisos",
        logbook: "Libro de novedades",
        indicators: "Indicadores",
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

describe("splitNavigation", () => {
  const items = (count: number): NavItem[] =>
    Array.from({ length: count }, (_, index) => ({ href: `/${index}`, label: `Destino ${index}`, icon: "home" }));

  it("muestra todos los destinos si caben en la barra", () => {
    expect(splitNavigation(items(5), 5)).toEqual({ tabs: items(5), more: [] });
  });

  it("con más destinos deja el último lugar para Más, en el mismo orden", () => {
    const { tabs, more } = splitNavigation(items(7), 5);
    expect(tabs.map((item) => item.href)).toEqual(["/0", "/1", "/2", "/3"]);
    expect(more.map((item) => item.href)).toEqual(["/4", "/5", "/6"]);
  });
});

describe("bottomNavigation", () => {
  it("deja fuera el inicio (es el logo del header) y corre los módulos a la izquierda", () => {
    const items: NavItem[] = [
      { href: "/", label: "Inicio", icon: "home" },
      { href: "/visitas", label: "Visitas", icon: "visitors" },
      { href: "/muro", label: "Muro", icon: "wall" },
    ];
    expect(bottomNavigation(items, 5)).toEqual({ tabs: items.slice(1), more: [] });
  });
});

describe("nombres cortos", () => {
  it("estacionamientos tiene un nombre corto para la pestaña del celular", () => {
    const items = buildNavigation({
      modules: {
        parking: true,
        wall: true,
        visitors: false,
        community: false,
        maintenance: false,
        pets: false,
        parcels: false,
        announcements: false,
        logbook: false,
        indicators: false,
      },
      labels: {
        parking: "Estacionamientos",
        wall: "Muro",
        visitors: "Visitas",
        community: "Comunidad",
        maintenance: "Solicitudes",
        pets: "Mascotas",
        parcels: "Encomiendas",
        announcements: "Avisos",
        logbook: "Libro de novedades",
        indicators: "Indicadores",
      },
    });
    expect(items.find((item) => item.icon === "parking")).toMatchObject({
      label: "Estacionamientos",
      shortLabel: "Estacionar",
    });
    expect(items.find((item) => item.icon === "wall")?.shortLabel).toBeUndefined();
  });
});
