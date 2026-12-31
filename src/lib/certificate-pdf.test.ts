import { crc32, deflateSync } from "node:zlib";
import { PDFDict, PDFDocument, PDFName, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { certificatePdf, fitSignature } from "./certificate-pdf";
import { wrap } from "./pdf-text";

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
  logo: null,
};
const rules = {
  document: "{empresa} certifica que:\n\n{personas}\n\n{reside} en la {vivienda}.\n\n{motivo}\n\n{comuna}, {fecha}.",
  purposeLine: "Para: {motivo}.",
  noPurposeLine: "Para los fines que estime conveniente.",
};

/** Un PNG RGBA con ruido, del tamaño de una firma escaneada (el ruido evita que se comprima a casi nada). */
function noisyPng(width: number, height: number): string {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8);
  const rows = Buffer.alloc((width * 4 + 1) * height);
  let seed = 7;
  for (let i = 0; i < rows.length; i++) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    rows[i] = i % (width * 4 + 1) === 0 ? 0 : seed % 256;
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]).toString("base64");
}

describe("certificatePdf", () => {
  it("con el símbolo del condominio y el logo de la administración, los dos van en la página", async () => {
    const bytes = await certificatePdf({
      document: { ...document, logo: { pngBase64: PIXEL, width: 300, height: 100 } },
      rules,
      verifyUrl: `https://app.example.com/certificado/${document.code}`,
      symbol: { pngBase64: PIXEL, width: 1, height: 1 },
      locale: "es-CL",
      timeZone: "America/Santiago",
    });
    const pdf = await PDFDocument.load(bytes);
    // * Firma, símbolo y logo: tres imágenes en la página.
    const images = pdf.getPage(0).node.Resources()?.lookup(PDFName.of("XObject"), PDFDict);
    expect(images?.keys()).toHaveLength(3);
  });

  it("con el símbolo para el QR, lo lleva también al centro del código", async () => {
    const bytes = await certificatePdf({
      document,
      rules,
      verifyUrl: `https://app.example.com/certificado/${document.code}`,
      qrLogo: { image: { pngBase64: PIXEL, width: 1, height: 1 }, color: "#0B4A58" },
      locale: "es-CL",
      timeZone: "America/Santiago",
    });
    const pdf = await PDFDocument.load(bytes);
    // * Firma y símbolo del QR.
    const images = pdf.getPage(0).node.Resources()?.lookup(PDFName.of("XObject"), PDFDict);
    expect(images?.keys()).toHaveLength(2);
  });

  it("acepta la firma con los saltos de línea que agrega el base64 de Postgres (antes se colgaba)", async () => {
    const png = noisyPng(500, 330).replace(/(.{76})/g, "$1\n");
    const bytes = await certificatePdf({
      document: { ...document, signature: { pngBase64: png, width: 500, height: 330 } },
      rules,
      verifyUrl: `https://app.example.com/certificado/${document.code}`,
      locale: "es-CL",
      timeZone: "America/Santiago",
    });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  }, 10_000);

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

describe("fitSignature", () => {
  const base = { room: 400, otherHeight: 150, fullSignature: 80 };

  it("con pocas personas, la firma completa y la lista con su paso normal", () => {
    expect(fitSignature({ ...base, peopleLines: 3 })).toEqual({ signatureMaxHeight: 80, peopleStep: 17 });
  });

  it("si falta espacio, primero se achica la firma", () => {
    // * 150 + 11 × 17 = 337: quedan 63 para la firma.
    expect(fitSignature({ ...base, peopleLines: 11 })).toEqual({ signatureMaxHeight: 63, peopleStep: 17 });
  });

  it("con la firma en su mínimo, se aprieta la lista sin pasar el espacio", () => {
    const { signatureMaxHeight, peopleStep } = fitSignature({ ...base, peopleLines: 15 });
    expect(signatureMaxHeight).toBe(40);
    expect(base.otherHeight + 15 * peopleStep + signatureMaxHeight).toBeCloseTo(base.room);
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
