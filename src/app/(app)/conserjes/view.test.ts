import { describe, expect, it } from "vitest";
import type { ConciergeOnDuty } from "@/types/content";
import { onDutyChanges, onDutyItems } from "./view";

const jorge: ConciergeOnDuty = {
  id: "c1",
  firstName: "Jorge",
  kind: "replacement",
  photo: "v1",
  until: "2027-01-02T11:00:00Z",
};
const ana: ConciergeOnDuty = { id: "c2", firstName: "Ana", kind: "regular", photo: null, until: null };

describe("onDutyItems", () => {
  it("dice hasta qué hora está de turno, en la hora del condominio, y quién ya terminó", () => {
    const [first, second] = onDutyItems([jorge, ana], "concierge");
    expect(first).toMatchObject({
      name: "Jorge",
      roleLabel: "Conserje de reemplazo",
      photoSrc: "/conserjes/fotos/c1?v=v1",
      onDuty: true,
      detail: "De turno hasta las 08:00",
    });
    expect(second).toMatchObject({ roleLabel: "Conserje", onDuty: false, detail: "Ya terminó su turno de hoy" });
    expect(second.photoSrc).toBeUndefined();
  });

  it("usa el nombre que eligió el condominio", () => {
    expect(onDutyItems([jorge], "guard")[0].roleLabel).toBe("Guardia de reemplazo");
  });

  it("la tarjeta cambia al terminar cada turno abierto", () => {
    expect(onDutyChanges([jorge, ana])).toEqual(["2027-01-02T11:00:00Z"]);
  });
});
