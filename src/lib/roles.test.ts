import { describe, expect, it } from "vitest";
import { can, canUseTotp, isRole, isStaff, requiresUnit, roles } from "./roles";

describe("can", () => {
  it("permite al comité, la administración y el super administrador encender o apagar módulos", () => {
    expect(roles.filter((role) => can(role, "modules:manage"))).toEqual(["committee", "admin", "superadmin"]);
  });

  it("no permite a un vecino administrar módulos", () => {
    expect(can("resident", "modules:manage")).toBe(false);
  });
});

describe("can parking:view-all", () => {
  it("solo conserjería, administración y super administrador ven todas las reservas", () => {
    expect(roles.filter((role) => can(role, "parking:view-all"))).toEqual(["concierge", "admin", "superadmin"]);
    expect(roles.filter((role) => can(role, "parking:cancel-any"))).toEqual(["concierge", "admin", "superadmin"]);
    expect(roles.filter((role) => can(role, "visitors:manage"))).toEqual(["concierge", "admin", "superadmin"]);
    expect(roles.filter((role) => can(role, "wall:publish"))).toEqual(["committee", "events", "admin", "superadmin"]);
    expect(roles.filter((role) => can(role, "wall:moderate"))).toEqual(["committee", "admin", "superadmin"]);
  });

  it("conserjería no administra módulos", () => {
    expect(can("concierge", "modules:manage")).toBe(false);
  });
});

describe("isRole", () => {
  it("reconoce solo los perfiles existentes", () => {
    expect(isRole("committee")).toBe(true);
    expect(isRole("root")).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });
});

describe("vivienda por perfil", () => {
  it("vecinos, comité y encargado de eventos tienen vivienda; conserjería y administración no", () => {
    expect(roles.filter(requiresUnit)).toEqual(["resident", "committee", "events"]);
    expect(roles.filter(isStaff)).toEqual(["concierge", "admin"]);
  });

  it("el super administrador puede tener vivienda o no", () => {
    expect(requiresUnit("superadmin")).toBe(false);
    expect(isStaff("superadmin")).toBe(false);
  });
});

describe("ingreso seguro", () => {
  it("solo el super administrador lo enciende", () => {
    expect(roles.filter((role) => can(role, "security:manage"))).toEqual(["superadmin"]);
  });

  it("conserjería no usa la app de códigos: su cuenta es compartida", () => {
    expect(roles.filter((role) => !canUseTotp(role))).toEqual(["concierge"]);
  });
});
