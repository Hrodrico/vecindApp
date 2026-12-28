import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { tintPng } from "@/lib/certificate-symbol";
import { PDF_FONT_DIR, PDF_FONT_FILES, type PdfBrand } from "@/lib/pdf-brand";
import { site } from "@/lib/site";
import { fullCommunityName } from "@/lib/site-name";

/** Lo que se lee del disco viaja con la función de cada PDF (`outputFileTracingIncludes`). */
const readAsset = (...path: string[]) => readFile(join(/* turbopackIgnore: true */ process.cwd(), ...path));

/** Una captura o un logo: si falta, el PDF sale sin él. */
export const readOptional = (...path: string[]): Promise<Uint8Array | null> => readAsset(...path).catch(() => null);

/** La marca del condominio para `lib/pdf-brand.ts`, con sus logos ya leídos. */
export async function loadPdfBrand(): Promise<PdfBrand> {
  const { mark, cover } = site.branding;
  const [markPng, coverPng] = await Promise.all(
    [mark, cover].map((path) => (path ? readOptional("public", path) : null)),
  );
  return {
    name: site.name,
    fullName: fullCommunityName(site.kind, site.name),
    colors: site.theme,
    mark: markPng && {
      primary: Buffer.from(tintPng(markPng, site.theme.primary).pngBase64, "base64"),
      light: markPng,
    },
    cover: coverPng,
  };
}

export async function loadPdfFonts() {
  const [regular, semibold, bold] = await Promise.all(
    [PDF_FONT_FILES.regular, PDF_FONT_FILES.semibold, PDF_FONT_FILES.bold].map((file) => readAsset(PDF_FONT_DIR, file)),
  );
  return { regular, semibold, bold };
}
