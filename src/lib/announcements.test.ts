import { describe, expect, it } from "vitest";
import type { Announcement } from "@/types/content";
import {
  canEditAnnouncement,
  defaultVisibleUntil,
  documentName,
  documentSize,
  homeOrder,
  isCurrent,
  isNightTime,
  isPdf,
  parseAnnouncement,
  parseAnnouncementEdit,
  parseAnnouncementTemplate,
  readCountLabel,
  templateDaysLabel,
  templateVisibleUntil,
  visibleToNeighbors,
  whenLabel,
} from "./announcements";

const today = "2026-12-14";
const fields = { title: "Corte de agua", body: "", eventOn: "", fromTime: "", toTime: "", visibleUntil: today };
const full = { ...fields, kind: "service", audience: "all", unitIds: [] as string[], push: true };
const isUnit = (id: string) => id.startsWith("casa-");

const item = (data: Partial<Announcement>): Announcement => ({
  id: "a",
  kind: "works",
  title: "Aviso",
  body: "",
  visibleUntil: today,
  unitIds: [],
  push: false,
  authorRole: "concierge",
  photos: [],
  publishedAt: "2026-12-14T12:00:00.000Z",
  read: false,
  ...data,
});

describe("vigencia", () => {
  it("propone solo hoy en trabajos y cortes, y una semana en lo perdido y los comunicados", () => {
    expect(defaultVisibleUntil("works", today)).toBe(today);
    expect(defaultVisibleUntil("service", today)).toBe(today);
    expect(defaultVisibleUntil("lost_found", today)).toBe("2026-12-21");
    expect(defaultVisibleUntil("notice", today)).toBe("2026-12-21");
  });

  it("si ocurre después, propone ese día", () => {
    expect(defaultVisibleUntil("works", today, "2026-12-16")).toBe("2026-12-16");
    expect(defaultVisibleUntil("notice", today, "2026-12-16")).toBe("2026-12-21");
  });

  it("es vigente hasta su último día y mientras nadie lo cierre", () => {
    expect(isCurrent(item({}), today)).toBe(true);
    expect(isCurrent(item({ visibleUntil: "2026-12-13" }), today)).toBe(false);
    expect(isCurrent(item({ resolvedAt: "2026-12-14T13:00:00.000Z" }), today)).toBe(false);
  });

  it("lo perdido deja de verse para los vecinos al cerrarse; el resto queda en los anteriores", () => {
    const closed = { resolvedAt: "2026-12-14T13:00:00.000Z" };
    expect(visibleToNeighbors(item({ kind: "lost_found" }), today)).toBe(true);
    expect(visibleToNeighbors(item({ kind: "lost_found", ...closed }), today)).toBe(false);
    expect(visibleToNeighbors(item({ kind: "works", ...closed }), today)).toBe(true);
  });
});

describe("whenLabel", () => {
  it("dice el día y las horas que se saben", () => {
    expect(whenLabel({}, today, "es-CL")).toBeNull();
    expect(whenLabel({ eventOn: today }, today, "es-CL")).toBe("Hoy");
    expect(whenLabel({ eventOn: today, toTime: "18:00" }, today, "es-CL")).toBe("Hoy, hasta las 18:00");
    expect(whenLabel({ eventOn: "2026-12-15", fromTime: "09:00" }, today, "es-CL")).toBe("Mañana, desde las 09:00");
    expect(whenLabel({ eventOn: today, fromTime: "10:00", toTime: "12:00" }, today, "es-CL")).toBe(
      "Hoy, 10:00 – 12:00",
    );
    expect(whenLabel({ eventOn: today, fromTime: "23:00", toTime: "01:00" }, today, "es-CL")).toBe(
      "Hoy, 23:00 – 01:00 (+1)",
    );
  });
});

describe("parseAnnouncement", () => {
  it("acepta lo mínimo: tipo y título", () => {
    expect(parseAnnouncement(full, today, isUnit)).toEqual({
      ok: true,
      input: { kind: "service", title: "Corte de agua", body: "", visibleUntil: today, unitIds: [], push: true },
    });
  });

  it("guarda las casas elegidas una sola vez, y las ignora si es para todos", () => {
    const some = parseAnnouncement(
      { ...full, audience: "units", unitIds: ["casa-1", "casa-1", "casa-2"] },
      today,
      isUnit,
    );
    expect(some.ok && some.input.unitIds).toEqual(["casa-1", "casa-2"]);
    const all = parseAnnouncement({ ...full, unitIds: ["casa-1"] }, today, isUnit);
    expect(all.ok && all.input.unitIds).toEqual([]);
  });

  it("exige título, tipo y, para casas elegidas, al menos una conocida", () => {
    const errors = (data: Partial<typeof full>) => {
      const parsed = parseAnnouncement({ ...full, ...data }, today, isUnit);
      return parsed.ok ? {} : parsed.errors;
    };
    expect(errors({ title: "  " })).toHaveProperty("title");
    expect(errors({ kind: "otro" })).toHaveProperty("kind");
    expect(errors({ audience: "units" })).toHaveProperty("unitIds");
    expect(errors({ audience: "units", unitIds: ["x"] })).toHaveProperty("unitIds");
  });

  it("rechaza fechas pasadas, imposibles o incoherentes", () => {
    const errors = (data: Partial<typeof fields>) => {
      const parsed = parseAnnouncementEdit({ ...fields, ...data }, today);
      return parsed.ok ? [] : Object.keys(parsed.errors);
    };
    expect(errors({ eventOn: "2026-12-13" })).toContain("eventOn");
    expect(errors({ eventOn: "2027-02-31" })).toContain("eventOn");
    expect(errors({ toTime: "18:00" })).toEqual(["eventOn"]);
    expect(errors({ eventOn: today, toTime: "25:00" })).toEqual(["toTime"]);
    expect(errors({ eventOn: today, fromTime: "10:00", toTime: "10:00" })).toEqual(["toTime"]);
    expect(errors({ eventOn: "2026-12-16" })).toEqual(["visibleUntil"]);
    expect(errors({ visibleUntil: "2026-12-13" })).toEqual(["visibleUntil"]);
    expect(errors({ visibleUntil: "2028-01-01" })).toEqual(["visibleUntil"]);
  });

  it("al corregir uno anterior, conserva las fechas que ya tenía", () => {
    const old = { eventOn: "2026-12-10", visibleUntil: "2026-12-10" };
    expect(parseAnnouncementEdit({ ...fields, ...old }, today, old).ok).toBe(true);
    expect(parseAnnouncementEdit({ ...fields, ...old, eventOn: "2026-12-09" }, today, old).ok).toBe(false);
  });
});

describe("quién corrige y en qué orden se ven", () => {
  it("la administración, cualquiera; la caseta, los suyos; el comité, solo si lo habilitaron", () => {
    expect(canEditAnnouncement({ id: "adm", role: "admin" }, { authorId: "caseta" })).toBe(true);
    expect(canEditAnnouncement({ id: "caseta", role: "concierge" }, { authorId: "caseta" })).toBe(true);
    expect(canEditAnnouncement({ id: "caseta", role: "concierge" }, { authorId: "adm" })).toBe(false);
    expect(canEditAnnouncement({ id: "c", role: "committee" }, { authorId: "c" })).toBe(false);
    expect(
      canEditAnnouncement(
        { id: "c", role: "committee", committeeGrants: ["committeeAnnouncements"] },
        { authorId: "c" },
      ),
    ).toBe(true);
    expect(canEditAnnouncement({ id: "v", role: "resident" }, { authorId: "v" })).toBe(false);
  });

  it("en el inicio van primero los cortes y luego lo que no se ha leído", () => {
    const order = homeOrder([
      item({ id: "leido", read: true, publishedAt: "2026-12-14T15:00:00.000Z" }),
      item({ id: "nuevo" }),
      item({ id: "corte", kind: "service", read: true, publishedAt: "2026-12-14T09:00:00.000Z" }),
    ]);
    expect(order.map(({ id }) => id)).toEqual(["corte", "nuevo", "leido"]);
  });

  it("cuenta las viviendas que lo leyeron", () => {
    expect(readCountLabel({ read: 32, total: 50 })).toBe("Lo leyeron 32 de 50 viviendas");
    expect(readCountLabel({ read: 1, total: 50 })).toBe("Lo leyó 1 de 50 viviendas");
    expect(readCountLabel({ read: 0, total: 50 })).toBe("Aún no lo lee nadie (50 viviendas)");
    expect(readCountLabel({ read: 1, total: 1 })).toBe("Lo leyó la vivienda");
  });

  it("de noche es entre las 22:00 y las 8:00", () => {
    expect(["21:59", "22:00", "03:00", "07:59", "08:00"].map(isNightTime)).toEqual([false, true, true, true, false]);
  });
});

describe("documento", () => {
  it("reconoce un PDF por su contenido", () => {
    expect(isPdf(new TextEncoder().encode("%PDF-1.7"))).toBe(true);
    expect(isPdf(new TextEncoder().encode("<html>"))).toBe(false);
    expect(isPdf(new Uint8Array())).toBe(false);
  });

  it("limpia el nombre y lo deja en .pdf", () => {
    expect(documentName("C:\\fakepath\\Citación asamblea.PDF")).toBe("Citación asamblea.pdf");
    expect(documentName('a"b<c>.pdf')).toBe("abc.pdf");
    expect(documentName("")).toBe("Documento.pdf");
  });

  it("muestra su peso", () => {
    expect(documentSize(1_240_000)).toBe("1,2 MB");
    expect(documentSize(340_400)).toBe("340 KB");
  });
});

describe("avisos rápidos", () => {
  const template = { kind: "service", title: " Sala de basura cerrada ", body: "", visibleDays: "1", push: false };

  it("valida el tipo, el título y los días a la vista", () => {
    expect(parseAnnouncementTemplate(template)).toEqual({
      ok: true,
      input: { kind: "service", title: "Sala de basura cerrada", body: "", visibleDays: 1, push: false },
    });
    const parsed = parseAnnouncementTemplate({ ...template, kind: "x", title: " ", visibleDays: "5" });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(Object.keys(parsed.errors).toSorted()).toEqual(["kind", "title", "visibleDays"]);
  });

  it("se ve los días que dice desde que se publica, o hasta el día en que ocurre si es después", () => {
    expect(templateVisibleUntil(0, today)).toBe(today);
    expect(templateVisibleUntil(1, today)).toBe("2026-12-15");
    expect(templateVisibleUntil(1, today, "2026-12-20")).toBe("2026-12-20");
  });

  it("nombra cuánto se ve", () => {
    expect([0, 1, 3, 7].map(templateDaysLabel)).toEqual(["Solo hoy", "Hasta mañana", "3 días", "Una semana"]);
  });
});
