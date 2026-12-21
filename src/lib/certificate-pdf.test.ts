import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { certificatePdf, wrap } from "./certificate-pdf";

// * Un PNG real de 1 × 1: pdf-lib lo decodifica entero.
const PIXEL = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

const document = {
  id: "c1",
  folio: 12,
  code: "0123456789abcdef0123456789abcdef",
  unitLabel: "Casa 7",
  people: [
    { name: "Ana Demo", document: "RUT 12.345.678-5" },
    { name: "Łukasz Ñuñez", document: "Documento AB123456" },
  ],
  purpose: "Beca",
  requestedBy: null,
  issuedAt: "2026-05-27T15:00:00Z",
  expiresAt: "2026-06-16T15:00:00Z",
  communityName: "Condominio Demo",
  issuer: {
    communityRut: "53000000-1",
    address: "Calle Falsa 123",
    commune: "Comuna Demo",
    companyName: "Administradora Demo SpA",
    companyRut: "76123456-0",
    representativeName: "Rosa Demo",
    representativeRut: "12345678-5",
    validityDays: 20,
  },
  signature: { pngBase64: PIXEL, width: 1, height: 1 },
};
const rules = {
  document: "{empresa} certifica que:\n\n{personas}\n\n{reside} en la {vivienda}.\n\n{motivo}\n\n{comuna}, {fecha}.",
  purposeLine: "Para: {motivo}.",
  noPurposeLine: "Para los fines que estime conveniente.",
};

describe("certificatePdf", () => {
  it("arma un PDF de una página con el folio en sus datos, aunque un nombre traiga letras fuera de Latin-1", async () => {
    const bytes = await certificatePdf({
      document,
      rules,
      verifyUrl: `https://app.example.com/certificado/${document.code}`,
      locale: "es-CL",
      timeZone: "America/Santiago",
    });
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getTitle()).toBe("Certificado de residencia, folio 12");
    expect(pdf.getSubject()).toBe("Casa 7, Condominio Demo");
  });
});

describe("wrap", () => {
  it("corta por palabras sin pasar el ancho", async () => {
    const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
    const lines = wrap(font, "uno dos tres cuatro cinco seis siete ocho", 12, 80);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(" ")).toBe("uno dos tres cuatro cinco seis siete ocho");
    for (const line of lines) expect(font.widthOfTextAtSize(line, 12)).toBeLessThanOrEqual(80);
  });
});
