import { describe, expect, it } from "vitest";
import type { WallRules } from "@/types/site";
import {
  appendPhoto,
  firstAttempt,
  isScreenshot,
  mainTarget,
  MAX_ATTEMPTS,
  nextAttempt,
  SCREENSHOT_QUALITY,
  thumbTarget,
  unreadablePhotoMessage,
  type CompressedPhoto,
} from "./image-compress";

const rules: WallRules = {
  maxPhotosPerPost: 10,
  maxPhotoDimension: 1600,
  maxPhotoBytes: 500_000,
  photoQuality: 0.8,
  thumbDimension: 480,
  thumbMaxBytes: 60_000,
  postsPerPage: 6,
  excerptLength: 120,
};
const target = mainTarget(rules, false);

describe("targets", () => {
  it("la principal usa las reglas de la foto y la miniatura las suyas", () => {
    expect(target).toEqual({ maxDimension: 1600, maxBytes: 500_000, quality: 0.8 });
    expect(thumbTarget(rules)).toEqual({ maxDimension: 480, maxBytes: 60_000, quality: 0.8 });
  });

  it("una captura de pantalla parte con más calidad", () => {
    expect(isScreenshot("image/png")).toBe(true);
    expect(isScreenshot("image/jpeg")).toBe(false);
    expect(mainTarget(rules, true).quality).toBe(SCREENSHOT_QUALITY);
  });
});

describe("firstAttempt", () => {
  it("reduce el lado mayor al máximo y mantiene la proporción", () => {
    expect(firstAttempt(4032, 3024, target)).toEqual({ width: 1600, height: 1200, quality: 0.8 });
    expect(firstAttempt(3024, 4032, target)).toEqual({ width: 1200, height: 1600, quality: 0.8 });
    expect(firstAttempt(4032, 3024, thumbTarget(rules))).toEqual({ width: 480, height: 360, quality: 0.8 });
  });

  it("no agranda fotos más chicas que el máximo", () => {
    expect(firstAttempt(800, 600, target)).toEqual({ width: 800, height: 600, quality: 0.8 });
  });
});

describe("nextAttempt", () => {
  it("primero baja la calidad y al llegar al mínimo achica la foto", () => {
    let attempt = firstAttempt(4032, 3024, target);
    const steps = [attempt];
    for (let i = 1; i < 6; i++) steps.push((attempt = nextAttempt(attempt, target)));
    expect(steps.map((s) => s.quality)).toEqual([0.8, 0.7, 0.6, 0.5, 0.7, 0.6]);
    expect(steps[4]).toMatchObject({ width: 1280, height: 960 });
  });

  it("siempre termina en una foto más chica dentro de los intentos", () => {
    let attempt = firstAttempt(4032, 3024, target);
    for (let i = 1; i < MAX_ATTEMPTS; i++) attempt = nextAttempt(attempt, target);
    expect(attempt.width).toBeLessThan(1600);
  });
});

describe("appendPhoto", () => {
  it("envía la foto y su miniatura", () => {
    const main = new Blob(["a"], { type: "image/webp" });
    const thumb = new Blob(["b"], { type: "image/webp" });
    const photo: CompressedPhoto = {
      main: { blob: main, width: 10, height: 10 },
      thumb: { blob: thumb, width: 5, height: 5 },
      encoder: "canvas",
      where: "worker",
      ms: 1,
    };
    const form = new FormData();
    appendPhoto(form, photo);
    expect(form.get("photo")).toBeInstanceOf(Blob);
    expect(form.get("thumb")).toBeInstanceOf(Blob);
  });
});

describe("unreadablePhotoMessage", () => {
  it("explica el caso HEIC", () => {
    expect(unreadablePhotoMessage({ name: "IMG_1.HEIC", type: "" })).toMatch(/HEIC/);
    expect(unreadablePhotoMessage({ name: "a.jpg", type: "image/jpeg" })).not.toMatch(/HEIC/);
  });
});
