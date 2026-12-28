import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { GUIDE_FULL_PATH, GUIDE_PRINT_PATH, guideAudienceParam } from "@/lib/guide";
import { Container } from "@/components/layout/Container";
import { GuideContents } from "@/components/guide/GuideContents";
import { GuideFaqList } from "@/components/guide/GuideFaqList";
import { GuideSectionCard } from "@/components/guide/GuideSectionCard";
import { buttonClass } from "@/components/ui/button-styles";
import { filterChipClass } from "@/components/ui/filter-styles";
import { BookIcon, DownloadIcon, PrinterIcon } from "@/components/ui/icons";
import { PageTools } from "@/components/ui/PageTools";
import { Skeleton, SkeletonList, SkeletonPage } from "@/components/ui/Skeleton";
import { guidePdfHref, loadGuide } from "./view";

export const metadata: Metadata = {
  title: "Ayuda",
};

/**
 * * Guía de uso según el perfil: arriba las preguntas frecuentes con su buscador y luego lo básico paso a paso. Los
 * * vecinos siguen en la guía completa; la caseta imprime la suya, y las tres se descargan en PDF. La gestión ve
 * * también las de los demás.
 */
export default function GuidePage({ searchParams }: PageProps<"/ayuda">) {
  return (
    <Container width="3xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Ayuda</h1>
        <p className="mt-1 text-muted">Cómo usar la app, paso a paso.</p>
      </header>
      <Suspense fallback={<GuideSkeleton />}>
        <GuideContent searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

async function GuideContent({ searchParams }: Pick<PageProps<"/ayuda">, "searchParams">) {
  const params = await searchParams;
  const guide = await loadGuide(params.guia, "basic");
  const booth = guide.audience === "booth";
  const sectionsTitle = { residents: "Lo básico", booth: "Tu turno, paso a paso", admin: "Tu trabajo, paso a paso" };

  return (
    <>
      {guide.tabs.length > 1 && (
        // * Cada guía es una página (comparte su enlace): son enlaces, no pestañas ARIA.
        <nav aria-label="Guía" className="flex flex-wrap gap-2">
          {guide.tabs.map((tab) => (
            <Link
              key={tab.value}
              href={tab.href}
              aria-current={tab.value === guide.audience ? "page" : undefined}
              className={filterChipClass(tab.value === guide.audience)}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      )}
      {booth && (
        <PageTools
          label="Herramientas de la ayuda"
          items={[
            {
              href: `${GUIDE_PRINT_PATH}?guia=${guideAudienceParam.booth}`,
              label: "Imprimir para la caseta",
              icon: <PrinterIcon className="h-5 w-5" />,
            },
            { href: guidePdfHref("booth"), label: "Descargar en PDF", icon: <DownloadIcon />, download: true },
          ]}
        />
      )}

      {guide.audience === "admin" && (
        <PageTools
          label="Herramientas de la ayuda"
          items={[{ href: guidePdfHref("admin"), label: "Descargar en PDF", icon: <DownloadIcon />, download: true }]}
        />
      )}

      <GuideFaqList items={guide.faqs} />

      <div className="space-y-4">
        <h2 className="text-xl font-semibold">{sectionsTitle[guide.audience]}</h2>
        {guide.audience === "admin" && <GuideContents items={guide.sections} />}
        {guide.sections.map((section) => (
          <GuideSectionCard key={section.id} {...section} hrefLabel={section.linkText} />
        ))}
      </div>

      {guide.hasFull && (
        <div className="flex flex-col items-start gap-3 rounded-2xl bg-surface p-5">
          <p className="font-semibold">¿Quieres saber más?</p>
          <p className="text-muted">
            La guía completa explica, paso a paso, todo lo que puedes hacer en la app. También puedes descargarla para
            leerla con calma o imprimirla.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href={GUIDE_FULL_PATH} className={buttonClass("secondary")}>
              <BookIcon aria-hidden className="h-5 w-5" />
              Ver la guía completa
            </Link>
            <a href={guidePdfHref("residents")} download className={buttonClass("secondary")}>
              <DownloadIcon aria-hidden className="h-5 w-5" />
              Descargar en PDF
            </a>
          </div>
        </div>
      )}
    </>
  );
}

function GuideSkeleton() {
  return (
    <SkeletonPage>
      <Skeleton className="h-12 w-full rounded-xl" />
      <SkeletonList rows={4} />
    </SkeletonPage>
  );
}
