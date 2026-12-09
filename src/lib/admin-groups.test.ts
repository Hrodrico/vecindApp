import { describe, expect, it } from "vitest";
import { closedAdminGroups, withAdminGroup } from "./admin-groups";

describe("closedAdminGroups", () => {
  it("lee los ids separados por espacio", () => {
    expect(closedAdminGroups("dia-a-dia configuracion")).toEqual(["dia-a-dia", "configuracion"]);
  });

  it("sin valor, ninguno cerrado", () => {
    expect(closedAdminGroups(null)).toEqual([]);
    expect(closedAdminGroups("")).toEqual([]);
  });
});

describe("withAdminGroup", () => {
  it("agrega el grupo al cerrarlo, sin repetirlo", () => {
    expect(withAdminGroup(null, "dia-a-dia", true)).toBe("dia-a-dia");
    expect(withAdminGroup("dia-a-dia", "dia-a-dia", true)).toBe("dia-a-dia");
    expect(withAdminGroup("dia-a-dia", "configuracion", true)).toBe("dia-a-dia configuracion");
  });

  it("lo quita al abrirlo y devuelve null si no queda ninguno", () => {
    expect(withAdminGroup("dia-a-dia configuracion", "dia-a-dia", false)).toBe("configuracion");
    expect(withAdminGroup("dia-a-dia", "dia-a-dia", false)).toBeNull();
  });
});
