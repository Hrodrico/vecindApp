import type { Metadata } from "next";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { PrintHeader } from "@/components/brand/PrintHeader";
import { Container } from "@/components/layout/Container";
import { GuideSectionCard } from "@/components/guide/GuideSectionCard";
import { PrintButton } from "@/components/privacy/PrintButton";
import { BackLink } from "@/components/ui/BackLink";
import { SkeletonList, SkeletonPage } from "@/components/ui/Skeleton";
import { guideHref, loadGuide } from "../view";

export const metadata: Metadata = {
  title: "Guía para imprimir · Ayuda",
};

/**
 * * La guía en una hoja para dejar en la caseta (o repartir a los vecinos): los pasos y las preguntas frecuentes con
 * * su respuesta a la vista, sin botones. Sale en la paleta clara aunque la pantalla esté en modo oscuro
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
  const label = guide.tabs.find(({ value }) => value === guide.audience)?.label ?? "";

  return (
    <article className="space-y-6">
      <div className="print:hidden">
        <BackLink href={guideHref(guide.audience)} to="Ayuda" />
      </div>
      <PrintHeader name={site.name} mark={site.branding.mark} />
      <header className="flex items-start justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight text-primary lg:text-3xl">Guía de uso · {label}</h1>
        <PrintButton label="Imprimir o guardar como PDF" />
      </header>

      <div className="space-y-4">
        {guide.sections.map((section) => (
          <GuideSectionCard key={section.id} {...section} />
        ))}
      </div>

      {guide.faqs.length > 0 && (
        <section aria-labelledby="preguntas-impresas" className="space-y-3 print:break-before-page">
          <h2 id="preguntas-impresas" className="text-xl font-semibold">
            Preguntas frecuentes
          </h2>
          <dl className="space-y-3">
            {guide.faqs.map((faq) => (
              <div key={faq.id} className="print:break-inside-avoid">
                <dt className="font-semibold">{faq.question}</dt>
                <dd className="text-muted">{faq.answer}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </article>
  );
}
