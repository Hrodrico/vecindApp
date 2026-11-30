import { describe, expect, it } from "vitest";
import { buildNavigation, isActiveHref } from "./navigation";

describe("buildNavigation", () => {
  it("incluye el inicio y los módulos activos con su etiqueta", () => {
    const items = buildNavigation({ modules: { parking: true }, labels: { parking: "Parking visitas" } });
    expect(items.map((item) => item.label)).toEqual(["Inicio", "Parking visitas"]);
  });

  it("omite los módulos desactivados", () => {
    const items = buildNavigation({ modules: { parking: false }, labels: { parking: "Parking" } });
    expect(items.map((item) => item.href)).toEqual(["/"]);
  });

  it("agrega la administración solo cuando se pide", () => {
    const config = { modules: { parking: true }, labels: { parking: "Parking" } };
    expect(buildNavigation(config).map((item) => item.href)).not.toContain("/administracion");
    expect(buildNavigation(config, { admin: true }).at(-1)?.href).toBe("/administracion");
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
