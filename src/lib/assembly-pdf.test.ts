import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { assemblyPdf, type AssemblyPdfInput } from "./assembly-pdf";
import { PDF_FONT_DIR, PDF_FONT_FILES } from "./pdf-brand";

const font = (file: string) => new Uint8Array(readFileSync(join(process.cwd(), PDF_FONT_DIR, file)));
const months = Array.from({ length: 12 }, (_, i) => `mes ${i + 1}`);
const section = {
  title: "Área",
  description: "Qué se cuenta.",
  stats: [{ label: "Reservas del mes pasado", value: "80", detail: "Igual que octubre" }],
  columns: [{ title: "Reservas por mes", values: months.map((_, i) => String(i)) }],
};
const input: AssemblyPdfInput = {
  title: "Resumen para la asamblea",
  subtitle: "De enero a diciembre",
  dataUntil: "Datos hasta hoy",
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
  copyright: "© 2027 Producto",
  changes: ["En noviembre, los reclamos subieron 75 %."],
  months,
  sections: [section, section, section],
};
const pages = async (value: Partial<AssemblyPdfInput>) =>
  (await PDFDocument.load(await assemblyPdf({ ...input, ...value }))).getPageCount();

describe("assemblyPdf", () => {
  it("portada y un área por página cuando no caben dos", async () => {
    expect(await pages({})).toBe(4);
  });

  it("un área sin números ni gráficos no falla, y sin áreas queda el aviso", async () => {
    expect(await pages({ sections: [{ ...section, stats: [], columns: [] }] })).toBe(2);
    expect(await pages({ sections: [], changes: [] })).toBe(2);
  });
});
