import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { NextRequest } from "next/server";
import { localDate } from "@/lib/datetime";
import { GUIDE_PDF_IMAGE_DIR, guideAudienceParam } from "@/lib/guide";
import { guidePdf } from "@/lib/guide-pdf";
import { PRODUCT_NAME } from "@/lib/product";
import { site } from "@/lib/site";
import { loadGuide } from "../view";

const titles = {
  residents: "Guía completa para vecinos",
  booth: "Guía de la caseta",
  admin: "Guía de la administración",
} as const;

/** Las capturas viajan con esta función (`outputFileTracingIncludes`); si falta una, el PDF sale sin ella. */
async function readImage(id: string): Promise<Uint8Array | null> {
  try {
    return await readFile(join(process.cwd(), GUIDE_PDF_IMAGE_DIR, `${id}.jpg`));
  } catch {
    return null;
  }
}

/** La guía entera en PDF (`?guia=`), con lo encendido en el condominio. Cada perfil descarga solo las que ve. */
export async function GET(request: NextRequest) {
  const guide = await loadGuide(request.nextUrl.searchParams.get("guia") ?? undefined);
  const withImage = new Set(guide.sections.filter(({ image }) => image).map(({ id }) => id));
  const pdf = await guidePdf({
    title: titles[guide.audience],
    communityName: site.name,
    copyright: `© ${localDate(new Date(), site.timeZone).slice(0, 4)} ${PRODUCT_NAME}`,
    color: site.theme.primary,
    sections: guide.sections,
    faqs: guide.faqs,
    image: async (id) => (withImage.has(id) ? readImage(id) : null),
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
