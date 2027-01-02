import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { conciergeCardPdf, type ConciergeCardPdfInput } from "./concierge-card-pdf";
import { PDF_FONT_DIR, PDF_FONT_FILES } from "./pdf-brand";

const font = (file: string) => new Uint8Array(readFileSync(join(process.cwd(), PDF_FONT_DIR, file)));
const input: ConciergeCardPdfInput = {
  title: "Ficha de identificación",
  subtitle: "Personal de conserjería",
  name: "Ana Soto",
  role: "Conserje de reemplazo",
  photo: null,
  tables: [{ title: "Datos", rows: [{ label: "Comunidad", value: "Condominio Demo" }] }],
  companyLogo: null,
  brand: {
    name: "Demo",
    fullName: "Condominio Demo",
    colors: {
      primary: "#0B4A58",
      success: "#1E7A3E",
      background: "#FBFAF7",
      foreground: "#13262B",
      muted: "#52646A",
    },
    mark: null,
    cover: null,
  },
  fonts: {
    regular: font(PDF_FONT_FILES.regular),
    semibold: font(PDF_FONT_FILES.semibold),
    bold: font(PDF_FONT_FILES.bold),
  },
  footer: { left: "Condominio Demo", right: "Uso administrativo" },
};
const load = async (value: Partial<ConciergeCardPdfInput>) =>
  PDFDocument.load(await conciergeCardPdf({ ...input, ...value }));

describe("conciergeCardPdf", () => {
  it("es una sola hoja, sin foto, con una apaisada y con todos los datos de la administración", async () => {
    const photo = new Uint8Array(
      await sharp({ create: { width: 64, height: 40, channels: 3, background: "#888" } })
        .jpeg()
        .toBuffer(),
    );
    const rows = Array.from({ length: 5 }, (_, i) => ({ label: `Dato ${i}`, value: "Un valor largo ".repeat(6) }));
    const tables = [0, 1, 2].map((i) => ({ title: `Tabla ${i}`, rows: rows.slice(0, 5 - i) }));
    const long = "María de los Ángeles Fernández-Larraín Etcheverry Valenzuela";
    for (const value of [{}, { photo }, { photo, tables, run: "11.111.111-1", name: long }])
      expect((await load(value)).getPageCount()).toBe(1);
  });

  it("un logo dañado no impide entregar la ficha", async () => {
    expect((await load({ companyLogo: new Uint8Array([1, 2, 3]) })).getPageCount()).toBe(1);
  });

  it("el título del documento dice de quién es", async () => {
    expect((await load({})).getTitle()).toBe("Ficha de identificación: Ana Soto · Demo");
  });
});
