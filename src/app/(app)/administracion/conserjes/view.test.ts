import { describe, expect, it } from "vitest";
import type { Concierge } from "@/types/content";
import { conciergeItems, type ConciergeAccess } from "./view";

const ana: Concierge = {
  id: "c1",
  rut: "11111111-1",
  firstName: "Ana",
  lastName: "Soto",
  status: "approved",
  hasPin: true,
  lockedUntil: null,
  createdAt: "2026-12-01T12:00:00Z",
  hasPasskey: false,
  kind: "regular",
  photo: null,
};
const announce = { today: "2027-01-02", shifts: [] };
const links = (access: ConciergeAccess, concierge = ana) =>
  conciergeItems([concierge], new Date("2027-01-02T12:00:00Z"), access)[0].links?.map(({ id }) => id);

describe("conciergeItems", () => {
  it("el comité que gestiona ve la ficha para vecinos, no los turnos ni la ficha completa", () => {
    expect(links({})).toEqual(["card"]);
    expect(links({ announce })).toEqual(["announce", "card"]);
  });
  it("la administración ve todo", () => {
    expect(links({ shifts: true, announce })).toEqual(["shifts", "announce", "card", "full-card"]);
  });
  it("el aviso de un reemplazo pide antes cuándo atiende", () => {
    const notice = (access: ConciergeAccess, status: Concierge["status"] = "approved") =>
      conciergeItems([{ ...ana, kind: "replacement", status }], new Date("2027-01-02T12:00:00Z"), access)[0];
    expect(notice({ announce }).links?.map(({ id }) => id)).toEqual(["card"]);
    expect(notice({ announce }).replacementNotice).toMatchObject({ action: "/avisos/nuevo", today: "2027-01-02" });
    expect(notice({}).replacementNotice).toBeUndefined();
    expect(notice({ announce }, "pending").replacementNotice).toBeUndefined();
  });
  it("a quien no está aprobado no se le presenta a los vecinos", () => {
    for (const status of ["pending", "rejected", "inactive"] as const)
      expect(links({ shifts: true, announce }, { ...ana, status })).toEqual(["shifts", "full-card"]);
  });
});
