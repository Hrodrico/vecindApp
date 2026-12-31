import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { GUIDE_PATH, guideAudienceParam } from "@/lib/guide";
import { Container } from "@/components/layout/Container";
import { GuideContents } from "@/components/guide/GuideContents";
import { GuideSectionCard } from "@/components/guide/GuideSectionCard";
import { BackLink } from "@/components/ui/BackLink";
import { SkeletonList, SkeletonPage } from "@/components/ui/Skeleton";
import { PageTools } from "@/components/ui/PageTools";
import { DownloadIcon } from "@/components/ui/icons";
import { guidePdfHref, loadGuide } from "../view";

export const metadata: Metadata = {
  title: "Guía completa · Ayuda",
};

/**
 * * La guía completa de los vecinos: lo básico y una sección por cada parte de la app que el condominio tiene encendida,
 * * para quien quiere leer el manual entero, aquí o en PDF. Va aparte de /ayuda para que lo básico se lea rápido.
 */
export default function FullGuidePage() {
  return (
    <Container width="3xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href={GUIDE_PATH} to="Ayuda" />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Guía completa</h1>
        <p className="mt-1 text-muted">Todo lo que puedes hacer en la app, parte por parte.</p>
      </header>
      <Suspense
        fallback={
          <SkeletonPage>
            <SkeletonList rows={6} />
          </SkeletonPage>
        }
      >
        <FullGuide />
      </Suspense>
    </Container>
  );
}

async function FullGuide() {
  const guide = await loadGuide(guideAudienceParam.residents);
  // * La caseta no tiene guía completa: su guía ya está entera en /ayuda.
  if (guide.audience !== "residents") redirect(GUIDE_PATH);

  return (
    <>
      <PageTools
        label="Herramientas de la guía"
        items={[{ href: guidePdfHref("residents"), label: "Descargar en PDF", icon: <DownloadIcon />, download: true }]}
      />
      <GuideContents items={guide.sections} />
      <div className="space-y-4">
        {guide.sections.map((section) => (
          <GuideSectionCard key={section.id} {...section} hrefLabel={section.linkText} />
        ))}
      </div>
    </>
  );
}
