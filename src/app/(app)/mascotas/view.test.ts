import { describe, expect, it } from "vitest";
import type { Pet, PetNotice, Unit } from "@/types/content";
import { petNoticeItem } from "./view";

const units = [{ id: "casa-4", label: "Casa 4" }] as Unit[];
const pet = { id: "m1", unitId: "casa-4", name: "Rocco", species: "dog", active: true, photos: [] } as unknown as Pet;
const now = new Date("2026-12-30T15:00:00Z");
const notice = { id: "a1", petId: "m1", reason: "loose", createdAt: "2026-12-30T12:15:00Z" } as PetNotice;

describe("petNoticeItem", () => {
  it("el personal ve la hora y cómo cerrarlo", () => {
    const item = petNoticeItem(notice, pet, { units, now, livesThere: false, staff: { people: [] } });
    expect(item.since).toMatch(/\d{2}:\d{2}/);
    expect(item.staff?.unitLabel).toBe("Casa 4");
    expect(item.answers).toBeUndefined();
  });

  it("quien es del comité y vive en la casa ve la tarjeta de la casa, sin la hora", () => {
    const item = petNoticeItem(notice, pet, { units, now, livesThere: true, staff: { people: [] } });
    expect(item.since).not.toMatch(/\d{2}:\d{2}/);
    expect(item.staff).toBeUndefined();
    expect(item.answers?.filter((answer) => answer.confirm).map((answer) => answer.value)).toEqual(["not-ours"]);
  });
});
