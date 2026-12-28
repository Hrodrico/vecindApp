import { describe, expect, it } from "vitest";
import {
  certificateDocumentText,
  certificateFileName,
  certificatePersonLine,
  certificateReady,
  certificateValid,
  certificateRequestText,
  displayRut,
  isCertificateCode,
  longDate,
  MAX_PURPOSE,
  parseCertificateIssuer,
  parseCertificateRequest,
  personLine,
  readCertificatePng,
} from "./certificates";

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

  it("deja el motivo en una línea: no agrega párrafos al certificado firmado", () => {
    const parsed = parseCertificateRequest(
      { personIds: ["p1"], purpose: "Banco.\n\n*Que además vive:*\r\n\r\nPersona Falsa" },
      household,
    );
    expect(parsed).toMatchObject({ ok: true, purpose: "Banco. *Que además vive:* Persona Falsa" });
  });

  it("rechaza sin personas, personas de otra vivienda o un motivo muy largo", () => {
    expect(parseCertificateRequest({ personIds: [], purpose: "" }, household).ok).toBe(false);
    expect(parseCertificateRequest({ personIds: ["p1", "otra"], purpose: "" }, household).ok).toBe(false);
    expect(parseCertificateRequest({ personIds: ["p1"], purpose: "a".repeat(MAX_PURPOSE + 1) }, household).ok).toBe(
      false,
    );
  });
});

const issuer = {
  communityRut: "53000000-1",
  address: "Calle Falsa 123",
  commune: "Comuna Demo",
  companyName: "Administradora Demo SpA",
  companyRut: "76123456-0",
  representativeName: "Rosa Demo",
  representativeRut: "12345678-5",
  validityDays: 20,
};
const rules = {
  document:
    "{empresa}, RUT {rutEmpresa}, del {condominio} (RUT {rutCondominio}), {direccion}, {comuna}:\n\n{personas}\n\n{reside} en la {vivienda}.\n\n{motivo}\n\n{comuna}, {fecha}.",
  purposeLine: "Para: {motivo}.",
  noPurposeLine: "Para los fines que estime conveniente.",
};

describe("certificateDocumentText", () => {
  const base = {
    communityName: "Condominio Demo",
    issuer,
    unitLabel: "Casa 7",
    people: [{ name: "Ana Demo", document: "RUT 12.345.678-5" }],
    purpose: null,
    issuedAt: "2026-05-27T15:00:00Z",
  };

  it("completa los datos del emisor con los RUT con puntos y el motivo por defecto", () => {
    const paragraphs = certificateDocumentText(rules, base, "es-CL", "America/Santiago");
    expect(paragraphs[0]).toBe(
      "Administradora Demo SpA, RUT 76.123.456-0, del Condominio Demo (RUT 53.000.000-1), Calle Falsa 123, Comuna Demo:",
    );
    expect(paragraphs[1]).toBe("Ana Demo, RUT 12.345.678-5");
    expect(paragraphs[2]).toBe("Reside en la Casa 7.");
    expect(paragraphs[3]).toBe("Para los fines que estime conveniente.");
    expect(paragraphs[4]).toBe("Comuna Demo, 27 de mayo de 2026.");
  });

  it("con varias personas va en plural y con el motivo del vecino", () => {
    const paragraphs = certificateDocumentText(
      rules,
      { ...base, purpose: "Beca", people: [...base.people, { name: "Beto Demo", document: null }] },
      "es-CL",
      "America/Santiago",
    );
    expect(paragraphs[1]).toBe("Ana Demo, RUT 12.345.678-5\nBeto Demo, sin RUT registrado");
    expect(paragraphs[2]).toBe("Residen en la Casa 7.");
    expect(paragraphs[3]).toBe("Para: Beca.");
  });
});

describe("parseCertificateIssuer", () => {
  const form: Record<string, string> = {
    companyName: " Administradora   Demo SpA ",
    companyRut: "76.123.456-0",
    representativeName: "Rosa Demo",
    representativeRut: "12.345.678-5",
    communityRut: "53.000.000-1",
    address: "Calle Falsa 123",
    commune: "Comuna Demo",
    validityDays: "20",
  };
  const read = (values: Record<string, string>) => (field: string) => values[field] ?? "";

  it("normaliza los RUT y los espacios", () => {
    expect(parseCertificateIssuer(read(form))).toEqual({ ok: true, issuer });
  });

  it("exige cada campo, RUT válidos y una vigencia de 1 a 90 días", () => {
    expect(parseCertificateIssuer(read({ ...form, commune: " " }))).toEqual({ ok: false, message: 'Falta "Comuna".' });
    expect(parseCertificateIssuer(read({ ...form, companyRut: "76.123.456-1" })).ok).toBe(false);
    expect(parseCertificateIssuer(read({ ...form, validityDays: "0" })).ok).toBe(false);
    expect(parseCertificateIssuer(read({ ...form, validityDays: "91" })).ok).toBe(false);
    expect(parseCertificateIssuer(read({ ...form, validityDays: "2.5" })).ok).toBe(false);
  });
});

describe("certificado listo y vigente", () => {
  it("se emite solo con todos los datos y la firma", () => {
    const signature = { pngBase64: "x", width: 10, height: 10 };
    expect(certificateReady(issuer, signature)).toBe(true);
    expect(certificateReady(issuer, null)).toBe(false);
    expect(certificateReady(null, signature)).toBe(false);
    expect(certificateReady({ ...issuer, address: "" }, signature)).toBe(false);
  });

  it("vence al pasar su fecha", () => {
    const now = new Date("2026-06-01T12:00:00Z");
    expect(certificateValid("2026-06-01T12:00:01Z", now)).toBe(true);
    expect(certificateValid("2026-06-01T12:00:00Z", now)).toBe(false);
  });

  it("muestra RUT, nombres de archivo y códigos como en el resto de la app", () => {
    expect(displayRut("76123456-0")).toBe("76.123.456-0");
    expect(displayRut("no es rut")).toBe("no es rut");
    expect(certificatePersonLine({ name: "Ana", document: null })).toBe("Ana, sin RUT registrado");
    expect(certificateFileName(12)).toBe("certificado-residencia-folio-12.pdf");
    expect(isCertificateCode("0123456789abcdef0123456789abcdef")).toBe(true);
    expect(isCertificateCode("../../etc")).toBe(false);
  });
});

describe("readCertificatePng", () => {
  /** Lo mínimo de un PNG: la firma del formato y la cabecera con el ancho y el alto. */
  function png(width: number, height: number, extra = 20) {
    const bytes = new Uint8Array(33 + extra);
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    const view = new DataView(bytes.buffer);
    view.setUint32(16, width);
    view.setUint32(20, height);
    return bytes;
  }

  it("lee el tamaño de un PNG", () => {
    expect(readCertificatePng(png(600, 200))).toEqual({ width: 600, height: 200 });
  });

  it("rechaza lo que no es PNG, lo que pesa de más o un tamaño imposible", () => {
    const jpeg = png(600, 200);
    jpeg[0] = 0xff;
    expect(readCertificatePng(jpeg)).toBeNull();
    expect(readCertificatePng(png(600, 200, 300_000))).toBeNull();
    expect(readCertificatePng(png(0, 200))).toBeNull();
    expect(readCertificatePng(png(5000, 200))).toBeNull();
  });
});
