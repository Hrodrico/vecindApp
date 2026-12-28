import type { Metadata } from "next";
import { Suspense } from "react";
import { documentFont } from "@/app/document-font";
import { localDate } from "@/lib/datetime";
import { productYear } from "@/lib/product";
import { site } from "@/lib/site";
import { fullCommunityName } from "@/lib/site-name";
import { PrintHeader } from "@/components/brand/PrintHeader";
import { Container } from "@/components/layout/Container";
import { GuideSheet } from "@/components/guide/GuideSheet";
import { PrintButton } from "@/components/privacy/PrintButton";
import { BackLink } from "@/components/ui/BackLink";
import { SkeletonList, SkeletonPage } from "@/components/ui/Skeleton";
import { guideDocumentTexts, guideHref, loadGuide } from "../view";

export const metadata: Metadata = {
  title: "Guía para imprimir · Ayuda",
};

/**
 * * La guía en una hoja para dejar en la caseta (o repartir a los vecinos): el contenido, los pasos y las
 * * preguntas frecuentes con su respuesta a la vista, sin capturas. Sale en la paleta clara aunque la pantalla esté en modo oscuro
 * * (`@media not print` en globals.css) y sin el header ni las barras de la app.
 */
export default function PrintableGuidePage({ searchParams }: PageProps<"/ayuda/imprimir">) {
  return (
    <Container width="3xl" className="space-y-6 py-6 lg:py-10 print:py-0">
      <Suspense
        fallback={
          <SkeletonPage>
            <SkeletonList rows={6} />
          </SkeletonPage>
        }
      >
        <PrintableGuide searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function PrintableGuide({ searchParams }: Pick<PageProps<"/ayuda/imprimir">, "searchParams">) {
  const params = await searchParams;
  const guide = await loadGuide(params.guia, "basic");
  const { title, subtitle } = guideDocumentTexts[guide.audience];
  const year = productYear(localDate(new Date(), site.timeZone));

  return (
    <article className={`${documentFont.className} space-y-8 print:space-y-4`}>
      <div className="print:hidden">
        <BackLink href={guideHref(guide.audience)} to="Ayuda" />
      </div>
      <PrintHeader
        name={fullCommunityName(site.kind, site.name)}
        mark={site.branding.mark}
        // * De los vecinos va solo lo básico: la completa se descarga en PDF.
        title={guide.audience === "residents" ? "Guía para vecinos" : title}
        subtitle={subtitle}
        edition={`Edición ${year}`}
      >
        <PrintButton label="Imprimir o guardar como PDF" text="Imprimir" />
      </PrintHeader>
      <GuideSheet sections={guide.sections} faqs={guide.faqs} />
    </article>
  );
}
