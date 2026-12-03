import { describe, expect, it } from "vitest";
import { certificateRequestText, longDate, MAX_PURPOSE, parseCertificateRequest, personLine } from "./certificates";

const household = [
  { id: "p1", name: "Ana Demo", rut: "12345678-5" },
  { id: "p2", name: "Andrés Demo", foreignId: "AB123456" },
  { id: "p3", name: "Beto Demo" },
];
const template =
  "Hola:\n\nCertificado para la {vivienda} del {condominio}:\n\n{personas}\n\n{motivo}\n\n{solicitante}\n\n{fecha}";
const request = {
  communityName: "Condominio Demo",
  unitLabel: "Casa 7",
  people: household.slice(0, 2),
  requesterName: "Ana Demo",
  date: new Date("2026-05-27T15:00:00Z"),
};

describe("personLine", () => {
  it("muestra el RUT, el documento o que no tiene", () => {
    expect(personLine(household[0])).toBe("Ana Demo, RUT 12.345.678-5");
    expect(personLine(household[1])).toBe("Andrés Demo, Documento AB123456");
    expect(personLine(household[2])).toBe("Beto Demo, sin RUT registrado");
  });
});

describe("certificateRequestText", () => {
  it("completa la plantilla con la vivienda, las personas, el motivo y la fecha", () => {
    const text = certificateRequestText(
      template,
      { ...request, purpose: "Registro Social de Hogares" },
      "es-CL",
      "America/Santiago",
    );
    expect(text).toContain("Certificado para la Casa 7 del Condominio Demo:");
    expect(text).toContain("- Ana Demo, RUT 12.345.678-5\n- Andrés Demo, Documento AB123456");
    expect(text).toContain("Lo necesito para: Registro Social de Hogares.");
    expect(text).toContain(longDate(request.date, "es-CL", "America/Santiago"));
  });

  it("sin motivo no deja un párrafo vacío", () => {
    const text = certificateRequestText(template, request, "es-CL", "America/Santiago");
    expect(text).not.toContain("Lo necesito");
    expect(text).not.toMatch(/\n{3,}/);
  });
});

describe("parseCertificateRequest", () => {
  it("acepta personas de la vivienda y el motivo opcional", () => {
    expect(parseCertificateRequest({ personIds: ["p1", "p2"], purpose: "  Beca " }, household)).toEqual({
      ok: true,
      people: household.slice(0, 2),
      purpose: "Beca",
    });
    expect(parseCertificateRequest({ personIds: ["p1"], purpose: "" }, household)).toMatchObject({
      purpose: undefined,
    });
  });

  it("rechaza sin personas, personas de otra vivienda o un motivo muy largo", () => {
    expect(parseCertificateRequest({ personIds: [], purpose: "" }, household).ok).toBe(false);
    expect(parseCertificateRequest({ personIds: ["p1", "otra"], purpose: "" }, household).ok).toBe(false);
    expect(parseCertificateRequest({ personIds: ["p1"], purpose: "a".repeat(MAX_PURPOSE + 1) }, household).ok).toBe(
      false,
    );
  });
});
