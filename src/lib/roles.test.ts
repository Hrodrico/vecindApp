import { describe, expect, it } from "vitest";
import { can, isRole, roles } from "./roles";

describe("can", () => {
  it("permite al comité, la administración y el super administrador encender o apagar módulos", () => {
    expect(roles.filter((role) => can(role, "modules:manage"))).toEqual(["committee", "admin", "superadmin"]);
  });

  it("no permite a un vecino administrar módulos", () => {
    expect(can("resident", "modules:manage")).toBe(false);
  });
});

describe("isRole", () => {
  it("reconoce solo los perfiles existentes", () => {
    expect(isRole("committee")).toBe(true);
    expect(isRole("root")).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });
});
