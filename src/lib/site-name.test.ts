import { describe, expect, it } from "vitest";
import { compactName, fullCommunityName } from "./site-name";

describe("compactName", () => {
  it("deja la inicial de cada palabra y los números completos", () => {
    expect(compactName("Santa Herminia IV")).toBe("SH IV");
    expect(compactName("Condominio Los Robles 2")).toBe("CLR 2");
  });

  it("salta las palabras en minúscula (de, del, la)", () => {
    expect(compactName("Parque de la Luz")).toBe("PL");
  });
});

describe("fullCommunityName", () => {
  it("pone el tipo de comunidad delante del nombre", () => {
    expect(fullCommunityName("Condominio", "Los Robles 2")).toBe("Condominio Los Robles 2");
  });

  it("sin tipo, queda solo el nombre", () => {
    expect(fullCommunityName(" ", "Los Robles 2")).toBe("Los Robles 2");
  });
});
