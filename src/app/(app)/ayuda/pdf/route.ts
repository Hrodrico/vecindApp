import type { NextRequest } from "next/server";
import { localDate } from "@/lib/datetime";
import { GUIDE_PDF_IMAGE_DIR, guideAudienceParam, guideDevice } from "@/lib/guide";
import { guidePdf } from "@/lib/guide-pdf";
import { loadPdfBrand, loadPdfFonts, readOptional } from "@/lib/pdf-assets";
import { PRODUCT_NAME, productYear } from "@/lib/product";
import { site } from "@/lib/site";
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

/** La guía entera en PDF (`?guia=`), con lo encendido en el condominio. Cada perfil descarga solo las que ve. */
export async function GET(request: NextRequest) {
  const guide = await loadGuide(request.nextUrl.searchParams.get("guia") ?? undefined);
  const withImage = new Set(guide.sections.filter(({ image }) => image).map(({ id }) => id));
  const [brand, fonts] = await Promise.all([loadPdfBrand(), loadPdfFonts()]);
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
