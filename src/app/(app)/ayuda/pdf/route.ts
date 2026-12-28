import type { NextRequest } from "next/server";
import { localDate } from "@/lib/datetime";
import { GUIDE_PDF_IMAGE_DIR, guideAudienceParam, guideDevice } from "@/lib/guide";
import { guidePdf } from "@/lib/guide-pdf";
import { loadPdfBrand, loadPdfFonts, readOptional } from "@/lib/pdf-assets";
import { PRODUCT_NAME, productYear } from "@/lib/product";
import { site } from "@/lib/site";
import { guideDocumentTexts, loadGuide } from "../view";

/** La guía entera en PDF (`?guia=`), con lo encendido en el condominio. Cada perfil descarga solo las que ve. */
export async function GET(request: NextRequest) {
  const guide = await loadGuide(request.nextUrl.searchParams.get("guia") ?? undefined);
  const withImage = new Set(guide.sections.filter(({ image }) => image).map(({ id }) => id));
  const [brand, fonts] = await Promise.all([loadPdfBrand(), loadPdfFonts()]);
  const year = productYear(localDate(new Date(), site.timeZone));
  const pdf = await guidePdf({
    ...guideDocumentTexts[guide.audience],
    edition: `Edición ${year}`,
    brand,
    fonts,
    copyright: `© ${year} ${PRODUCT_NAME}`,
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
