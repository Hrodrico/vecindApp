import { describe, expect, it } from "vitest";
import type { PhotoRules } from "@/types/site";
import { isPhotoOrder, nextPhotoSortOrder, photoInfo, photosOfPost, readPhotoUpload, validatePhoto } from "./photos";

// * Reglas propias del test: no dependen de la config de ningún condominio.
const rules: PhotoRules = {
  maxPhotoDimension: 1600,
  maxPhotoBytes: 500_000,
  photoQuality: 0.8,
  thumbDimension: 480,
  thumbMaxBytes: 60_000,
};

const text = (value: string) => [...value].map((c) => c.charCodeAt(0));
const le24 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff];

/** Cabecera de un WebP extendido (VP8X) con esas dimensiones. */
function webpVp8x(width: number, height: number, size = 64) {
  const bytes = new Uint8Array(size);
  bytes.set([
    ...text("RIFF"),
    0,
    0,
    0,
    0,
    ...text("WEBP"),
    ...text("VP8X"),
    10,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    ...le24(width - 1),
    ...le24(height - 1),
  ]);
  return bytes;
}

/** Cabecera de un WebP con pérdida (VP8), el que suele producir el navegador. */
function webpVp8(width: number, height: number) {
  const bytes = new Uint8Array(40);
  bytes.set([...text("RIFF"), 0, 0, 0, 0, ...text("WEBP"), ...text("VP8 "), 0, 0, 0, 0, 0, 0, 0, 0x9d, 0x01, 0x2a]);
  bytes.set([width & 0xff, width >> 8, height & 0xff, height >> 8], 26);
  return bytes;
}

/** JPEG mínimo: SOI, un segmento APP0 y el SOF0 con las dimensiones. */
function jpeg(width: number, height: number) {
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe0,
    0x00,
    0x04,
    0x00,
    0x00,
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    0x03,
    0,
    0,
    0,
    0,
  ]);
}

describe("photoInfo", () => {
  it("lee tipo y dimensiones de WebP (VP8X y VP8) y JPEG", () => {
    expect(photoInfo(webpVp8x(1600, 1200))).toEqual({ type: "image/webp", width: 1600, height: 1200 });
    expect(photoInfo(webpVp8(800, 600))).toEqual({ type: "image/webp", width: 800, height: 600 });
    expect(photoInfo(jpeg(1024, 768))).toEqual({ type: "image/jpeg", width: 1024, height: 768 });
  });

  it("rechaza lo que no es WebP ni JPEG, aunque diga serlo", () => {
    expect(photoInfo(new Uint8Array(text("<svg xmlns='http://www.w3.org/2000/svg'></svg>")))).toBeNull();
    expect(photoInfo(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]))).toBeNull();
  });
});

describe("nextPhotoSortOrder", () => {
  it("va después de la última foto, aunque haya huecos por fotos quitadas", () => {
    expect(nextPhotoSortOrder([])).toBe(0);
    expect(nextPhotoSortOrder([{ sortOrder: 0 }, { sortOrder: 1 }])).toBe(2);
    expect(nextPhotoSortOrder([{ sortOrder: 4 }, { sortOrder: 2 }])).toBe(5);
  });
});

describe("photosOfPost / isPhotoOrder", () => {
  const photos = [{ id: "a" }, { id: "b" }, { id: "c" }];

  it("solo considera fotos de la publicación, sin repetir", () => {
    expect(photosOfPost(photos, ["b", "x", "b", "a"])).toEqual(["b", "a"]);
    expect(photosOfPost(photos, [])).toEqual([]);
  });

  it("un orden trae cada foto una sola vez", () => {
    expect(isPhotoOrder(photos, ["c", "a", "b"])).toBe(true);
    expect(isPhotoOrder(photos, ["c", "a"])).toBe(false);
    expect(isPhotoOrder(photos, ["c", "a", "a"])).toBe(false);
    expect(isPhotoOrder(photos, ["c", "a", "x"])).toBe(false);
  });
});

describe("validatePhoto", () => {
  it("acepta una foto dentro de las reglas", () => {
    expect(validatePhoto(webpVp8x(1600, 900), rules)).toMatchObject({ ok: true, info: { width: 1600 } });
  });

  it("rechaza dimensiones o peso sobre el máximo", () => {
    expect(validatePhoto(webpVp8x(1601, 900), rules)).toMatchObject({
      ok: false,
      message: expect.stringContaining("1600 píxeles"),
    });
    expect(validatePhoto(webpVp8x(800, 600, 500_001), rules)).toMatchObject({
      ok: false,
      message: expect.stringContaining("500 KB"),
    });
  });
});

describe("validatePhoto (miniatura)", () => {
  it("usa los límites de la miniatura", () => {
    expect(validatePhoto(webpVp8x(480, 360), rules, "thumb")).toMatchObject({ ok: true });
    expect(validatePhoto(webpVp8x(481, 360), rules, "thumb")).toMatchObject({
      ok: false,
      message: "La miniatura mide más de 480 píxeles por lado.",
    });
    expect(validatePhoto(webpVp8x(400, 300, 60_001), rules, "thumb")).toMatchObject({
      ok: false,
      message: expect.stringContaining("La miniatura pesa"),
    });
  });
});

describe("readPhotoUpload", () => {
  const blob = (bytes: Uint8Array) => new File([bytes.slice().buffer], "foto.webp", { type: "image/webp" });

  it("lee la foto y su miniatura", async () => {
    const result = await readPhotoUpload(blob(webpVp8x(1600, 900)), blob(webpVp8x(480, 270)), rules);
    expect(result).toMatchObject({ ok: true, photo: { width: 1600, thumb: { width: 480, height: 270 } } });
  });

  it("acepta la foto sin miniatura (una página abierta antes de las miniaturas)", async () => {
    const result = await readPhotoUpload(blob(webpVp8x(800, 600)), null, rules);
    expect(result).toMatchObject({ ok: true, photo: { width: 800 } });
    expect(result.ok && result.photo.thumb).toBeUndefined();
  });

  it("rechaza si falta la foto o la miniatura no cumple", async () => {
    expect(await readPhotoUpload(null, null, rules)).toMatchObject({ ok: false });
    expect(await readPhotoUpload(blob(webpVp8x(800, 600)), blob(webpVp8x(800, 600)), rules)).toMatchObject({
      ok: false,
      message: expect.stringContaining("La miniatura"),
    });
  });
});
