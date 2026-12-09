import { describe, expect, it } from "vitest";
import { closedPanels, withPanel } from "./collapsible-panels";

describe("closedPanels", () => {
  it("lee los ids separados por espacio", () => {
    expect(closedPanels("dia-a-dia registrar-ingreso")).toEqual(["dia-a-dia", "registrar-ingreso"]);
  });

  it("sin valor, ninguno cerrado", () => {
    expect(closedPanels(null)).toEqual([]);
    expect(closedPanels("")).toEqual([]);
  });
});

describe("withPanel", () => {
  it("agrega el panel al cerrarlo, sin repetirlo", () => {
    expect(withPanel(null, "dia-a-dia", true)).toBe("dia-a-dia");
    expect(withPanel("dia-a-dia", "dia-a-dia", true)).toBe("dia-a-dia");
    expect(withPanel("dia-a-dia", "registrar-ingreso", true)).toBe("dia-a-dia registrar-ingreso");
  });

  it("lo quita al abrirlo y devuelve null si no queda ninguno", () => {
    expect(withPanel("dia-a-dia configuracion", "dia-a-dia", false)).toBe("configuracion");
    expect(withPanel("dia-a-dia", "dia-a-dia", false)).toBeNull();
  });
});
