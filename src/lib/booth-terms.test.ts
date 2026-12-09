import { describe, expect, it } from "vitest";
import { boothText, isBoothTerm, roleLabel } from "./booth-terms";

describe("boothText", () => {
  it("con conserje deja el texto tal cual", () => {
    expect(boothText("Turno de conserjería", "concierge")).toBe("Turno de conserjería");
  });

  it("con guardia cambia cada forma y respeta la mayúscula", () => {
    expect(boothText("Turno de conserjería", "guard")).toBe("Turno de guardia");
    expect(boothText("Conserjes de la caseta", "guard")).toBe("Guardias de la caseta");
    expect(boothText("Cambiar de conserje", "guard")).toBe("Cambiar de guardia");
    expect(boothText("Conserjería lo usa para avisarte.", "guard")).toBe("Guardia lo usa para avisarte.");
    expect(boothText("pídelo a la conserjería", "guard")).toBe("pídelo a la guardia");
  });

  it("no toca otras palabras", () => {
    expect(boothText("Conservar la reserva", "guard")).toBe("Conservar la reserva");
  });
});

describe("roleLabel", () => {
  it("el perfil de la caseta toma el nombre del condominio", () => {
    expect(roleLabel("concierge", "guard")).toBe("Guardia");
    expect(roleLabel("concierge", "concierge")).toBe("Conserjería");
    expect(roleLabel("admin", "guard")).toBe("Administración");
  });
});

describe("isBoothTerm", () => {
  it("acepta solo conserje o guardia", () => {
    expect(isBoothTerm("guard")).toBe(true);
    expect(isBoothTerm("portero")).toBe(false);
  });
});
