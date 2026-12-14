import { describe, expect, it } from "vitest";
import { can, canUseTotp, committeeFeatures, isRole, isStaff, requiresUnit, roles } from "./roles";

describe("can", () => {
  it("permite a la administración y el super administrador encender o apagar módulos", () => {
    expect(roles.filter((role) => can({ role }, "modules:manage"))).toEqual(["admin", "superadmin"]);
  });

  it("el comité tiene solo lo que le habilitaron", () => {
    expect(can({ role: "committee" }, "wall:publish")).toBe(false);
    expect(can({ role: "committee", committeeGrants: ["committeeWall"] }, "wall:publish")).toBe(true);
    expect(can({ role: "committee", committeeGrants: ["committeeWall"] }, "modules:manage")).toBe(false);
    expect(can({ role: "committee", committeeGrants: [...committeeFeatures] }, "committee:manage")).toBe(false);
  });

  it("el comité entra a Administración solo si tiene algo que hacer ahí", () => {
    expect(can({ role: "committee", committeeGrants: ["committeeWall", "committeePets"] }, "admin:open")).toBe(false);
    expect(can({ role: "committee", committeeGrants: ["committeeVehicles"] }, "admin:open")).toBe(true);
  });

  it("lo del comité no le sirve a otro perfil", () => {
    expect(can({ role: "resident", committeeGrants: [...committeeFeatures] }, "wall:moderate")).toBe(false);
  });

  it("no permite a un vecino administrar módulos", () => {
    expect(can({ role: "resident" }, "modules:manage")).toBe(false);
  });
});

describe("can parking:view-all", () => {
  it("solo conserjería, administración y super administrador ven todas las reservas", () => {
    expect(roles.filter((role) => can({ role }, "parking:view-all"))).toEqual(["concierge", "admin", "superadmin"]);
    expect(roles.filter((role) => can({ role }, "parking:cancel-any"))).toEqual(["concierge", "admin", "superadmin"]);
    expect(roles.filter((role) => can({ role }, "visitors:manage"))).toEqual(["concierge", "admin", "superadmin"]);
    expect(roles.filter((role) => can({ role }, "wall:publish"))).toEqual(["events", "admin", "superadmin"]);
    expect(roles.filter((role) => can({ role }, "wall:moderate"))).toEqual(["admin", "superadmin"]);
  });

  it("conserjería no administra módulos", () => {
    expect(can({ role: "concierge" }, "modules:manage")).toBe(false);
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
    expect(roles.filter((role) => can({ role }, "security:manage"))).toEqual(["superadmin"]);
  });

  it("conserjería no usa la app de códigos: su cuenta es compartida", () => {
    expect(roles.filter((role) => !canUseTotp(role))).toEqual(["concierge"]);
  });
});
