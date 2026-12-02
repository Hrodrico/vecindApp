import { describe, expect, it } from "vitest";
import type { UpcomingEvent, WallTag } from "@/types/content";
import {
  excerpt,
  parseComment,
  parsePost,
  shortName,
  parseTagName,
  parseUpcomingEvent,
  visibleUpcomingEvents,
} from "./wall";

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
    expect(parseUpcomingEvent(fields, context)).toMatchObject({
      ok: true,
      input: { startsAt: "2026-12-20T22:00:00.000Z" },
    });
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
