import { describe, expect, it } from "vitest";
import { compactName } from "./site-name";

describe("compactName", () => {
  it("deja la inicial de cada palabra y los números completos", () => {
    expect(compactName("Santa Herminia IV")).toBe("SH IV");
    expect(compactName("Condominio Los Robles 2")).toBe("CLR 2");
  });

  it("salta las palabras en minúscula (de, del, la)", () => {
    expect(compactName("Parque de la Luz")).toBe("PL");
  });
});
