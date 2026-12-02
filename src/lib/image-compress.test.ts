import { describe, expect, it } from "vitest";
import type { WallRules } from "@/types/site";
import { firstAttempt, MAX_ATTEMPTS, nextAttempt } from "./image-compress";

const rules: WallRules = {
  maxPhotosPerPost: 10,
  maxPhotoDimension: 1600,
  maxPhotoBytes: 500_000,
  photoQuality: 0.8,
  postsPerPage: 6,
  excerptLength: 120,
};

describe("firstAttempt", () => {
  it("reduce el lado mayor al máximo y mantiene la proporción", () => {
    expect(firstAttempt(4032, 3024, rules)).toEqual({ width: 1600, height: 1200, quality: 0.8 });
    expect(firstAttempt(3024, 4032, rules)).toEqual({ width: 1200, height: 1600, quality: 0.8 });
  });

  it("no agranda fotos más chicas que el máximo", () => {
    expect(firstAttempt(800, 600, rules)).toEqual({ width: 800, height: 600, quality: 0.8 });
  });
});

describe("nextAttempt", () => {
  it("primero baja la calidad y al llegar al mínimo achica la foto", () => {
    let attempt = firstAttempt(4032, 3024, rules);
    const steps = [attempt];
    for (let i = 1; i < 6; i++) steps.push((attempt = nextAttempt(attempt, rules)));
    expect(steps.map((s) => s.quality)).toEqual([0.8, 0.7, 0.6, 0.5, 0.7, 0.6]);
    expect(steps[4]).toMatchObject({ width: 1280, height: 960 });
  });

  it("siempre termina en una foto más chica dentro de los intentos", () => {
    let attempt = firstAttempt(4032, 3024, rules);
    for (let i = 1; i < MAX_ATTEMPTS; i++) attempt = nextAttempt(attempt, rules);
    expect(attempt.width).toBeLessThan(1600);
  });
});
