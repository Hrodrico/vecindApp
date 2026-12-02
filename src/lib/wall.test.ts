import { describe, expect, it } from "vitest";
import type { UpcomingEvent, WallTag } from "@/types/content";
import type { WallRules } from "@/types/site";
import {
  excerpt,
  pageCount,
  parseComment,
  parsePage,
  parsePost,
  shortName,
  parseTagName,
  parseUpcomingEvent,
  photoInfo,
  isPhotoOrder,
  nextPhotoSortOrder,
  photosOfPost,
  validatePhoto,
  visibleUpcomingEvents,
} from "./wall";

// * Reglas propias del test: no dependen de la config de ningún condominio.
const rules: WallRules = { maxPhotosPerPost: 3, maxPhotoDimension: 1600, maxPhotoBytes: 500_000, photoQuality: 0.8, postsPerPage: 6, excerptLength: 120 };

const text = (value: string) => [...value].map((c) => c.charCodeAt(0));
const le24 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff];

/** Cabecera de un WebP extendido (VP8X) con esas dimensiones. */
function webpVp8x(width: number, height: number, size = 64) {
  const bytes = new Uint8Array(size);
  bytes.set([...text("RIFF"), 0, 0, 0, 0, ...text("WEBP"), ...text("VP8X"), 10, 0, 0, 0, 0, 0, 0, 0, ...le24(width - 1), ...le24(height - 1)]);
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
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x03, 0, 0, 0, 0]);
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
    expect(validatePhoto(webpVp8x(1601, 900), rules)).toMatchObject({ ok: false, message: expect.stringContaining("1600 píxeles") });
    expect(validatePhoto(webpVp8x(800, 600, 500_001), rules)).toMatchObject({ ok: false, message: expect.stringContaining("500 KB") });
  });
});

describe("shortName", () => {
  it("toma el primer nombre y el primer apellido", () => {
    expect(shortName("Rodrigo Andrés Raggi Palma")).toBe("Rodrigo Raggi");
    expect(shortName("Juan Pérez Soto")).toBe("Juan Pérez");
    expect(shortName("  Ana   Demo ")).toBe("Ana Demo");
    expect(shortName("Conserjería")).toBe("Conserjería");
  });
});

describe("parsePost", () => {
  const tags: WallTag[] = [
    { id: "navidad", name: "Navidad", active: true },
    { id: "vieja", name: "Vieja", active: false },
  ];

  it("limpia el texto y acepta una etiqueta activa", () => {
    expect(parsePost({ title: " Adornos ", body: " La conserjería ya está lista ", tagId: "navidad" }, tags)).toEqual({
      ok: true,
      input: { title: "Adornos", body: "La conserjería ya está lista", tagId: "navidad" },
    });
  });

  it("pide título y no usa etiquetas desactivadas", () => {
    expect(parsePost({ title: " ", body: "", tagId: "" }, tags).ok).toBe(false);
    expect(parsePost({ title: "Hola", body: "", tagId: "vieja" }, tags).ok).toBe(false);
    // * Al editar, la publicación conserva la etiqueta desactivada que ya tenía.
    expect(parsePost({ title: "Hola", body: "", tagId: "vieja" }, tags, "vieja").ok).toBe(true);
  });
});

describe("parseComment y parseTagName", () => {
  it("valida el comentario", () => {
    expect(parseComment("  ¡Qué lindo!  ")).toEqual({ ok: true, body: "¡Qué lindo!" });
    expect(parseComment("   ").ok).toBe(false);
    expect(parseComment("a".repeat(1001)).ok).toBe(false);
  });

  it("no repite etiquetas, sin importar mayúsculas", () => {
    const tags: WallTag[] = [{ id: "a", name: "Navidad", active: true }];
    expect(parseTagName("navidad", tags).ok).toBe(false);
    expect(parseTagName("Navidad", tags, "a").ok).toBe(true);
    expect(parseTagName(" Halloween ", tags)).toEqual({ ok: true, name: "Halloween" });
  });
});

describe("próximo evento", () => {
  const now = new Date("2026-12-01T15:00:00Z");
  const context = { now, timeZone: "America/Santiago" };
  const fields = { title: "Navidad", date: "2026-12-20", time: "19:00", location: "Plaza", linkUrl: "", note: "" };

  it("guarda la fecha en UTC según la zona del condominio", () => {
    expect(parseUpcomingEvent(fields, context)).toMatchObject({ ok: true, input: { startsAt: "2026-12-20T22:00:00.000Z" } });
  });

  it("rechaza fechas pasadas y enlaces que no son https", () => {
    expect(parseUpcomingEvent({ ...fields, date: "2026-11-30" }, context).ok).toBe(false);
    expect(parseUpcomingEvent({ ...fields, linkUrl: "http://forms.example.com" }, context).ok).toBe(false);
    expect(parseUpcomingEvent({ ...fields, linkUrl: "javascript:alert(1)" }, context).ok).toBe(false);
  });

  it("se muestra hasta que termina el día del evento", () => {
    const events: UpcomingEvent[] = [
      { id: "ayer", title: "Ayer", startsAt: "2026-11-30T22:00:00Z" },
      { id: "hoy", title: "Hoy temprano", startsAt: "2026-12-01T12:00:00Z" },
      { id: "luego", title: "Navidad", startsAt: "2026-12-20T22:00:00Z" },
    ];
    expect(visibleUpcomingEvents(events, now, "America/Santiago").map((e) => e.id)).toEqual(["hoy", "luego"]);
  });
});

describe("páginas del muro", () => {
  it("calcula cuántas páginas hay (al menos una)", () => {
    expect(pageCount(0, 6)).toBe(1);
    expect(pageCount(6, 6)).toBe(1);
    expect(pageCount(7, 6)).toBe(2);
  });

  it("lee la página de la URL y la acota a las que existen", () => {
    expect(parsePage(undefined, 3)).toBe(1);
    expect(parsePage("2", 3)).toBe(2);
    expect(parsePage("9", 3)).toBe(3);
    expect(parsePage("0", 3)).toBe(1);
    expect(parsePage("abc", 3)).toBe(1);
    expect(parsePage(["2", "3"], 3)).toBe(1);
  });
});

describe("excerpt", () => {
  it("deja el texto corto tal cual (sin saltos de línea extra)", () => {
    expect(excerpt("  Hola\n\nvecinos  ", 20)).toEqual({ text: "Hola vecinos", truncated: false });
  });

  it("corta el texto largo en una palabra completa y agrega …", () => {
    expect(excerpt("Se cortará la luz el martes por mantención del transformador.", 30)).toEqual({
      text: "Se cortará la luz el martes…",
      truncated: true,
    });
  });

  it("corta en el límite si no hay espacios", () => {
    expect(excerpt("a".repeat(50), 10)).toEqual({ text: `${"a".repeat(10)}…`, truncated: true });
  });
});
