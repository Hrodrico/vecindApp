import { describe, expect, it } from "vitest";
import type { LogbookEntry } from "@/types/content";
import {
  canAnswerLogbook,
  canCorrectLogbook,
  filterLogbook,
  groupByShift,
  logbookDayOf,
  logbookDayRange,
  logbookTime,
  logbookTimeHint,
  openComplaints,
  parseLogbookAnswer,
  parseLogbookCorrection,
  parseLogbookDay,
  parseLogbookEntry,
  parseLogbookFilter,
  parseLogbookPhrase,
  shiftStartAt,
} from "./logbook";

// * Santiago en diciembre: UTC−3.
const timeZone = "America/Santiago";
const shiftTimes = ["08:00", "20:00"];
const now = new Date("2026-12-15T13:00:00Z"); // 10:00 en Santiago
const isUnit = (id: string) => id.startsWith("casa-");
const fields = { kind: "novelty", time: "", activity: "Ronda perimetral", notes: "", unitId: "" };

const entry = (data: Partial<LogbookEntry>): LogbookEntry => ({
  id: "e",
  kind: "novelty",
  occurredAt: "2026-12-15T12:00:00.000Z",
  activity: "Ronda",
  notes: "",
  unitId: null,
  status: null,
  response: null,
  respondedAt: null,
  responderRole: null,
  authorId: "p1",
  authorRole: "concierge",
  conciergeId: null,
  createdAt: "2026-12-15T12:00:00.000Z",
  editedAt: null,
  versions: [],
  photos: [],
  ...data,
});

describe("logbookTime", () => {
  const at = (time: string, when = now) => {
    const result = logbookTime(time, when, timeZone);
    return result.ok ? result.at.toISOString() : result.error;
  };

  it("sin hora, la de ahora; con hora, la de hoy", () => {
    expect(logbookTime("", now, timeZone)).toEqual({ ok: true, at: now, yesterday: false });
    expect(at("09:15")).toBe("2026-12-15T12:15:00.000Z");
  });

  it("una hora muy adelantada es de ayer (pasada la medianoche)", () => {
    const night = new Date("2026-12-15T03:30:00Z"); // 00:30
    expect(logbookTime("23:50", night, timeZone)).toMatchObject({ ok: true, yesterday: true });
    expect(at("23:50", night)).toBe("2026-12-15T02:50:00.000Z");
  });

  it("acepta unos minutos adelantados (el reloj) y rechaza hasta una hora adelantada (un error de tipeo)", () => {
    expect(at("10:03")).toBe("2026-12-15T13:03:00.000Z");
    expect(at("10:30")).toBe("Esa hora aún no llega.");
    expect(at("11:00")).toBe("Esa hora aún no llega.");
    expect(logbookTime("11:05", now, timeZone)).toMatchObject({ ok: true, yesterday: true });
  });

  it("rechaza un formato inválido", () => {
    expect(at("25:00")).toBe("Escribe la hora como 14:30.");
  });
});

describe("logbookTimeHint", () => {
  it("dice el día solo si queda como de ayer", () => {
    expect(logbookTimeHint("09:15", now, timeZone, "es-CL")).toBeNull();
    expect(logbookTimeHint("10:30", now, timeZone, "es-CL")).toBeNull();
    expect(logbookTimeHint("", now, timeZone, "es-CL")).toBeNull();
    expect(logbookTimeHint("23:50", now, timeZone, "es-CL")).toBe("Se anotará ayer, lun 14 dic.");
  });
});

describe("parseLogbookEntry", () => {
  it("una novedad no lleva vivienda", () => {
    const parsed = parseLogbookEntry({ ...fields, unitId: "casa-4" }, now, timeZone, isUnit);
    expect(parsed).toEqual({
      ok: true,
      input: { kind: "novelty", occurredAt: now.toISOString(), activity: "Ronda perimetral", notes: "", unitId: null },
    });
  });

  it("un reclamo puede nombrar una vivienda del condominio", () => {
    const parsed = parseLogbookEntry({ ...fields, kind: "complaint", unitId: "casa-4" }, now, timeZone, isUnit);
    expect(parsed.ok && parsed.input.unitId).toBe("casa-4");
    const wrong = parseLogbookEntry({ ...fields, kind: "complaint", unitId: "x" }, now, timeZone, isUnit);
    expect(wrong.ok || wrong.errors.unitId).toBe("Elige una vivienda de la lista.");
  });

  it("marca cada campo con error", () => {
    const parsed = parseLogbookEntry({ ...fields, kind: "otro", time: "9", activity: " " }, now, timeZone, isUnit);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(Object.keys(parsed.errors).sort()).toEqual(["activity", "kind", "time"]);
  });
});

describe("parseLogbookCorrection", () => {
  it("corrige el texto y la vivienda de un reclamo", () => {
    expect(parseLogbookCorrection({ activity: " Ruidos ", notes: "", unitId: "casa-2" }, "complaint", isUnit)).toEqual({
      ok: true,
      input: { activity: "Ruidos", notes: "", unitId: "casa-2" },
    });
    expect(parseLogbookCorrection({ activity: "", notes: "", unitId: "" }, "novelty", isUnit).ok).toBe(false);
  });
});

describe("parseLogbookAnswer y parseLogbookPhrase", () => {
  it("exige la respuesta, salvo para cerrar uno que ya tenía", () => {
    expect(parseLogbookAnswer(" ", false)).toEqual({ ok: false, error: "Escribe la respuesta." });
    expect(parseLogbookAnswer("", true)).toEqual({ ok: true, response: "" });
    expect(parseLogbookAnswer("Se habló con la casa", false)).toEqual({ ok: true, response: "Se habló con la casa" });
  });

  it("una frase no queda vacía", () => {
    expect(parseLogbookPhrase(" Ronda sin novedades ")).toEqual({ ok: true, text: "Ronda sin novedades", notes: "" });
    expect(parseLogbookPhrase("Ronda", " Portones cerrados ")).toEqual({
      ok: true,
      text: "Ronda",
      notes: "Portones cerrados",
    });
    expect(parseLogbookPhrase("Ronda", "x".repeat(2001)).ok).toBe(false);
    expect(parseLogbookPhrase("").ok).toBe(false);
  });
});

describe("turnos", () => {
  it("el inicio del turno en que cae una hora", () => {
    expect(shiftStartAt(now, shiftTimes, timeZone).toISOString()).toBe("2026-12-15T11:00:00.000Z");
    const night = new Date("2026-12-15T05:00:00Z"); // 02:00 del martes: turno de noche del lunes
    expect(shiftStartAt(night, shiftTimes, timeZone).toISOString()).toBe("2026-12-14T23:00:00.000Z");
  });

  it("el día del libro va de un turno de la mañana al siguiente", () => {
    expect(logbookDayRange("2026-12-15", shiftTimes, timeZone)).toEqual({
      from: new Date("2026-12-15T11:00:00Z"),
      to: new Date("2026-12-16T11:00:00Z"),
    });
    expect(logbookDayOf(new Date("2026-12-15T05:00:00Z"), shiftTimes, timeZone)).toBe("2026-12-14");
    expect(logbookDayOf(now, shiftTimes, timeZone)).toBe("2026-12-15");
  });

  it("agrupa por turno, el más reciente primero y cada uno en orden", () => {
    const groups = groupByShift(
      [
        entry({ id: "a", occurredAt: "2026-12-15T13:00:00.000Z" }),
        entry({ id: "b", occurredAt: "2026-12-15T05:00:00.000Z" }),
        entry({ id: "c", occurredAt: "2026-12-15T12:00:00.000Z" }),
      ],
      shiftTimes,
      timeZone,
    );
    expect(groups.map((group) => [group.label, group.entries.map((item) => item.id)])).toEqual([
      ["08:00 a 20:00", ["c", "a"]],
      ["20:00 a 08:00", ["b"]],
    ]);
  });

  it("parseLogbookDay acepta un día válido que no sea futuro", () => {
    expect(parseLogbookDay("2026-12-10", "2026-12-15")).toBe("2026-12-10");
    expect(parseLogbookDay("2026-12-20", "2026-12-15")).toBe("2026-12-15");
    expect(parseLogbookDay("2026-02-30", "2026-12-15")).toBe("2026-12-15");
    expect(parseLogbookDay(undefined, "2026-12-15")).toBe("2026-12-15");
  });
});

describe("quién corrige y responde", () => {
  const concierge = { id: "p1", role: "concierge" as const };
  const shift = { now, conciergeId: null, shiftTimes, timeZone };

  it("quien lo escribió, en su turno y con el mismo conserje", () => {
    expect(canCorrectLogbook(concierge, entry({}), shift)).toBe(true);
    expect(canCorrectLogbook(concierge, entry({ conciergeId: "c1" }), shift)).toBe(false);
    expect(canCorrectLogbook({ ...concierge, id: "p2" }, entry({}), shift)).toBe(false);
    expect(canCorrectLogbook(concierge, entry({}), { ...shift, now: new Date("2026-12-15T23:00:00Z") })).toBe(false);
  });

  it("la administración responde los reclamos; la caseta no", () => {
    const complaint = entry({ kind: "complaint", status: "open" });
    expect(canAnswerLogbook({ role: "admin" }, complaint)).toBe(true);
    expect(canAnswerLogbook({ role: "admin" }, entry({}))).toBe(false);
    expect(canAnswerLogbook({ role: "concierge" }, complaint)).toBe(false);
    expect(canAnswerLogbook({ role: "committee", committeeGrants: ["committeeLogbook"] }, complaint)).toBe(true);
    expect(canAnswerLogbook({ role: "committee" }, complaint)).toBe(false);
  });
});

describe("filtros", () => {
  it("por tipo y los reclamos abiertos", () => {
    const items = [
      entry({ id: "a" }),
      entry({ id: "b", kind: "complaint", status: "open", occurredAt: "2026-12-15T12:30:00.000Z" }),
      entry({ id: "c", kind: "complaint", status: "closed" }),
      entry({ id: "d", kind: "complaint", status: "open", occurredAt: "2026-12-14T12:00:00.000Z" }),
    ];
    expect(parseLogbookFilter("reclamos")).toBe("complaint");
    expect(parseLogbookFilter("x")).toBe("all");
    expect(filterLogbook(items, "novelty").map((item) => item.id)).toEqual(["a"]);
    expect(openComplaints(items).map((item) => item.id)).toEqual(["d", "b"]);
  });
});
