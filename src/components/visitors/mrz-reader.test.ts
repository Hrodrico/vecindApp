import { describe, expect, it } from "vitest";
import { guideBox, looksLikeMrz, mrzCrop } from "./mrz-reader";

const line = (text: string) => [...text].map((char, x) => ({ char, x }));

describe("mrz-reader", () => {
  it("el recuadro de la cédula cabe centrado en la vista", () => {
    const box = guideBox();
    expect(box.left).toBeGreaterThan(0);
    expect(box.top).toBeGreaterThan(0);
    expect(box.left + box.width).toBeLessThan(1);
    expect(box.top + box.height).toBeLessThan(1);
  });

  it("recorta la franja de la MRZ dentro de la cámara, también si la cámara es 16:9", () => {
    for (const [width, height] of [
      [1280, 960],
      [1920, 1080],
      [1080, 1920],
    ]) {
      const crop = mrzCrop(width, height);
      expect(crop.x).toBeGreaterThanOrEqual(0);
      expect(crop.y).toBeGreaterThan(height / 2 - height * 0.2);
      expect(crop.x + crop.width).toBeLessThanOrEqual(width);
      expect(crop.y + crop.height).toBeLessThanOrEqual(height);
      expect(crop.width).toBeGreaterThan(crop.height);
    }
  });

  it("reconoce líneas de la MRZ aunque aún no se lean bien", () => {
    expect(looksLikeMrz([line("INCHL1234<<<<<"), line("PEREZ<SOTO<<ANA<<<<")])).toBe(true);
    expect(looksLikeMrz([line("REPUBLICA DE CHILE"), line("INCHL1234<<<<<")])).toBe(false);
  });
});
