import { describe, expect, it } from "vitest";
import type { PetNoticeReason } from "@/types/content";
import {
  parsePetNotice,
  petNoticeAnswers,
  petNoticeMessage,
  petNoticeReasons,
  petNoticeReasonsFor,
  petNoticeText,
} from "./pet-notices";

const reasons = Object.keys(petNoticeReasons) as PetNoticeReason[];

describe("avisos a la casa de una mascota", () => {
  it("la correa se ofrece solo para los perros", () => {
    expect(petNoticeReasonsFor("dog")).toContain("leash");
    expect(petNoticeReasonsFor("cat")).not.toContain("leash");
    expect(parsePetNotice({ reason: "leash", note: "" }, "cat").ok).toBe(false);
  });

  it("valida el motivo y la nota", () => {
    expect(parsePetNotice({ reason: "loose", note: "  En la plaza " }, "dog")).toEqual({
      ok: true,
      input: { reason: "loose", note: "En la plaza" },
    });
    expect(parsePetNotice({ reason: "", note: "" }, "dog").ok).toBe(false);
    expect(parsePetNotice({ reason: "other", note: " " }, "dog").ok).toBe(false);
    expect(parsePetNotice({ reason: "loose", note: "a".repeat(201) }, "dog").ok).toBe(false);
    // * Las fecas, solo si alguien la vio: una sospecha no se le avisa a nadie.
    expect(parsePetNotice({ reason: "waste", note: "" }, "cat").ok).toBe(false);
    expect(parsePetNotice({ reason: "waste", note: "", seen: true }, "cat").ok).toBe(true);
  });

  it("arma el texto con la nota primero", () => {
    expect(petNoticeText({ reason: "loose", name: "Rocco", note: "En la plaza" })).toEqual({
      title: "Vieron a Rocco fuera de casa",
      body: "En la plaza. Por favor, ve a buscar a tu mascota.",
    });
    expect(petNoticeText({ reason: "other", name: "Rocco", note: "Rompió una bolsa." }).body).toBe("Rompió una bolsa.");
  });

  it("ningún texto insinúa que avisó un vecino", () => {
    for (const reason of reasons)
      expect(petNoticeMessage("Ana Soto", { reason, name: "Michi" })).not.toMatch(/avisó|denunci|reclam|llamó/i);
  });

  it("la casa responde según el motivo; la que está en la caseta la cierra el personal", () => {
    expect(petNoticeAnswers({ reason: "loose" })).toEqual(["on-way", "resolved", "not-ours"]);
    expect(petNoticeAnswers({ reason: "loose", onWayName: "Ana Soto" })).toEqual(["resolved", "not-ours"]);
    expect(petNoticeAnswers({ reason: "held" })).toEqual(["on-way", "not-ours"]);
    expect(petNoticeAnswers({ reason: "waste" })).toEqual(["resolved", "not-ours"]);
  });
});
