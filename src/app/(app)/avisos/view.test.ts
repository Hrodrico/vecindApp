import { describe, expect, it } from "vitest";
import { conciergeIntroduction } from "./view";

const ana = { id: "c1", firstName: "Ana", lastName: "Soto", kind: "replacement", photo: "v1" } as const;
const context = {
  concierge: ana,
  period: { from: "2026-12-31", to: "2026-12-31", shift: "20:00" },
  term: "concierge",
  signature: ["Administración Demo"],
  today: "2026-12-31",
  shiftTimes: ["08:00", "20:00"],
} as const;
const introduce = (value: Partial<Parameters<typeof conciergeIntroduction>[0]> = {}) =>
  conciergeIntroduction({
    ...context,
    shiftTimes: [...context.shiftTimes],
    signature: [...context.signature],
    ...value,
  });

describe("conciergeIntroduction", () => {
  it("presenta al reemplazo con su foto y su ficha para vecinos, nunca la completa", () => {
    const { template, attachment, photo } = introduce();
    expect(template).toMatchObject({
      kind: "notice",
      title: "Reemplazo en la conserjería: jueves 31 de diciembre",
      visibleDays: 1,
      push: false,
    });
    expect(attachment).toEqual({
      href: "/conserjes/ficha/c1?desde=2026-12-31&hasta=2026-12-31&turno=20%3A00",
      name: "Ficha Ana Soto.pdf",
    });
    expect(photo?.href).toContain("/conserjes/fotos/c1");
  });
  it("un titular va sin fechas, sin foto si no tiene, y con el nombre del condominio para el personal", () => {
    const { template, attachment, photo } = introduce({
      concierge: { ...ana, kind: "regular", photo: null },
      term: "guard",
    });
    expect(template).toMatchObject({ visibleDays: 7 });
    expect(`${template.title} ${template.body}`).not.toContain("conserjería");
    expect(attachment.href).toBe("/conserjes/ficha/c1");
    expect(photo).toBeUndefined();
  });
});
