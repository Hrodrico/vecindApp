import { describe, expect, it } from "vitest";
import {
  introductionText,
  parseReplacement,
  replacementQuery,
  replacementRows,
  replacementSentence,
  replacementTitle,
  replacementVisibleDays,
  shiftOptions,
} from "./replacement";

const shiftTimes = ["08:00", "20:00"];
const zone = { locale: "es-CL", timeZone: "America/Santiago" };
const today = "2026-12-31";
const context = { ...zone, today, shiftTimes };
const tonight = { from: today, to: today, shift: "20:00" };

describe("parseReplacement", () => {
  it("sin un primer día válido no hay período", () => {
    for (const desde of [undefined, "", "2026-02-31", "mañana", ["2026-12-31"]])
      expect(parseReplacement({ desde }, shiftTimes)).toBeNull();
  });
  it("un «hasta» que falta o es anterior queda en el mismo día, y uno lejano se acota a un año", () => {
    for (const hasta of [undefined, "", "2026-12-01"])
      expect(parseReplacement({ desde: today, hasta }, shiftTimes)).toEqual({ from: today, to: today, shift: null });
    expect(parseReplacement({ desde: today, hasta: "2099-01-01" }, shiftTimes)?.to).toBe("2027-12-31");
  });
  it("solo acepta un turno del condominio, y vuelve igual desde la URL", () => {
    expect(parseReplacement({ desde: today, turno: "15:00" }, shiftTimes)?.shift).toBeNull();
    expect(parseReplacement(Object.fromEntries(new URLSearchParams(replacementQuery(tonight))), shiftTimes)).toEqual(
      tonight,
    );
  });
});

describe("shiftOptions", () => {
  it("de día y de noche con dos turnos, las horas con tres y nada con uno", () => {
    expect(shiftOptions(shiftTimes, zone.timeZone)).toEqual([
      { value: "08:00", name: "de día", hours: "08:00 a 20:00" },
      { value: "20:00", name: "de noche", hours: "20:00 a 08:00" },
    ]);
    expect(shiftOptions(["00:00", "08:00", "16:00"], zone.timeZone).map(({ name }) => name)).toContain(
      "de 16:00 a 00:00",
    );
    expect(shiftOptions(["08:00"], zone.timeZone)).toEqual([]);
  });
});

describe("textos del reemplazo", () => {
  it("un turno de hoy, de otro día, todos y varios días", () => {
    expect(replacementSentence(tonight, context)).toBe(
      "durante el turno de noche de hoy, jueves 31 de diciembre de 2026 (20:00 a 08:00)",
    );
    const friday = { from: "2027-01-01", to: "2027-01-01", shift: "08:00" };
    expect(replacementSentence(friday, context)).toBe(
      "durante el turno de día del viernes 1 de enero de 2027 (08:00 a 20:00)",
    );
    expect(replacementSentence({ ...friday, shift: null }, context)).toBe("durante el viernes 1 de enero de 2027");
    expect(replacementSentence({ ...tonight, to: "2027-01-04" }, context)).toBe(
      "del jueves 31 de diciembre de 2026 al lunes 4 de enero de 2027, en el turno de noche (20:00 a 08:00)",
    );
  });
  it("el título", () => {
    expect(replacementTitle(tonight, "es-CL")).toBe("jueves 31 de diciembre");
    expect(replacementTitle({ ...tonight, to: "2027-01-04" }, "es-CL")).toBe("del 31 de diciembre al 4 de enero");
    expect(replacementTitle({ from: "2027-01-04", to: "2027-01-18", shift: null }, "es-CL")).toBe(
      "del 4 al 18 de enero",
    );
  });
  it("las filas de la ficha", () => {
    expect(replacementRows(tonight, context)).toEqual([
      { label: "Día", value: "Jueves 31 de diciembre de 2026" },
      { label: "Turno", value: "De noche, 20:00 a 08:00" },
    ]);
    expect(replacementRows({ ...tonight, to: "2027-01-04", shift: null }, context).map(({ label }) => label)).toEqual([
      "Desde",
      "Hasta",
    ]);
  });
  it("el aviso completo, sin período y el de un titular", () => {
    const ana = { firstName: "Ana", lastName: "Soto", kind: "replacement", photo: null } as const;
    const text = { concierge: ana, signature: ["Administración Demo", "Empresa"], t: (value: string) => value };
    expect(introductionText({ ...text, period: tonight, ...context })).toEqual({
      title: "Reemplazo en la conserjería: jueves 31 de diciembre",
      body: [
        "Estimados propietarios y residentes:",
        "Informamos a la comunidad que durante el turno de noche de hoy, jueves 31 de diciembre de 2026 (20:00 a 08:00), Ana Soto atenderá la conserjería en calidad de reemplazo.",
        "Se adjunta su ficha de identificación para conocimiento de todos los residentes.",
        "Saludos cordiales,\nAdministración Demo\nEmpresa",
      ].join("\n\n"),
    });
    expect(introductionText({ ...text, period: null, ...context }).title).toBe("Reemplazo en la conserjería");
    const regular = introductionText({ ...text, concierge: { ...ana, kind: "regular" }, period: null, ...context });
    expect(regular.title).toBe("Quién atiende la conserjería");
    expect(regular.body).not.toContain("reemplazo");
  });
});

describe("replacementVisibleDays", () => {
  it("hasta que termina: el turno de noche y todos los turnos, también al día siguiente", () => {
    expect(replacementVisibleDays(tonight, today, shiftTimes)).toBe(1);
    expect(replacementVisibleDays({ ...tonight, shift: "08:00" }, today, shiftTimes)).toBe(0);
    expect(replacementVisibleDays({ ...tonight, to: "2027-01-04", shift: null }, today, shiftTimes)).toBe(5);
  });
});
