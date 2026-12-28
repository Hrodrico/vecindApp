import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { NextRequest } from "next/server";
import { tintPng } from "@/lib/certificate-symbol";
import { localDate } from "@/lib/datetime";
import { GUIDE_PDF_IMAGE_DIR, guideAudienceParam, guideDevice } from "@/lib/guide";
import { guidePdf } from "@/lib/guide-pdf";
import { PDF_FONT_DIR, PDF_FONT_FILES, type PdfBrand } from "@/lib/pdf-brand";
import { PRODUCT_NAME, productYear } from "@/lib/product";
import { site } from "@/lib/site";
import { fullCommunityName } from "@/lib/site-name";
import { loadGuide } from "../view";

const texts = {
  residents: {
    title: "Guía completa para vecinos",
    subtitle: "Aprende paso a paso cómo usar la app de tu condominio",
  },
  booth: { title: "Guía de la caseta", subtitle: "Lo que haces en cada turno, explicado paso a paso" },
  admin: {
    title: "Guía de la administración",
    subtitle: "Cómo manejar la app del condominio, paso a paso",
  },
} as const;

/** Lo que se lee del disco viaja con esta función (`outputFileTracingIncludes`). */
const readAsset = (...path: string[]) => readFile(join(/* turbopackIgnore: true */ process.cwd(), ...path));

/** Una captura o un logo: si falta, el PDF sale sin él. */
const readOptional = (...path: string[]): Promise<Uint8Array | null> => readAsset(...path).catch(() => null);

async function loadBrand(): Promise<PdfBrand> {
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

async function loadFonts() {
  const [regular, semibold, bold] = await Promise.all(
    [PDF_FONT_FILES.regular, PDF_FONT_FILES.semibold, PDF_FONT_FILES.bold].map((file) => readAsset(PDF_FONT_DIR, file)),
  );
  return { regular, semibold, bold };
}

/** La guía entera en PDF (`?guia=`), con lo encendido en el condominio. Cada perfil descarga solo las que ve. */
export async function GET(request: NextRequest) {
  const guide = await loadGuide(request.nextUrl.searchParams.get("guia") ?? undefined);
  const withImage = new Set(guide.sections.filter(({ image }) => image).map(({ id }) => id));
  const [brand, fonts] = await Promise.all([loadBrand(), loadFonts()]);
  const edition = productYear(localDate(new Date(), site.timeZone));
  const pdf = await guidePdf({
    ...texts[guide.audience],
    edition: `Edición ${edition}`,
    brand,
    fonts,
    copyright: `© ${edition} ${PRODUCT_NAME}`,
    device: guideDevice(guide.audience),
    sections: guide.sections,
    faqs: guide.faqs,
    image: async (id) => (withImage.has(id) ? readOptional(GUIDE_PDF_IMAGE_DIR, `${id}.jpg`) : null),
  });
  return new Response(pdf.slice().buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="guia-${guideAudienceParam[guide.audience]}.pdf"`,
      // * Cambia con los módulos encendidos y con el perfil: siempre se arma de nuevo.
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
