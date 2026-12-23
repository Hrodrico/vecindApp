import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { GUIDE_PATH, guideAudienceParam } from "@/lib/guide";
import { Container } from "@/components/layout/Container";
import { GuideSectionCard } from "@/components/guide/GuideSectionCard";
import { BackLink } from "@/components/ui/BackLink";
import { SkeletonList, SkeletonPage } from "@/components/ui/Skeleton";
import { loadGuide } from "../view";

export const metadata: Metadata = {
  title: "Guía completa · Ayuda",
};

/**
 * * La guía completa de los vecinos: una sección por cada parte de la app que el condominio tiene encendida, para quien
 * * quiere leer el manual entero. Va aparte de /ayuda para que lo básico se lea rápido.
 */
export default function FullGuidePage() {
  return (
    <Container width="3xl" className="space-y-6 py-6 lg:py-10">
      <BackLink href={GUIDE_PATH} to="Ayuda" />
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Guía completa</h1>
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
  const guide = await loadGuide(guideAudienceParam.residents, "full");
  // * La caseta no tiene guía completa: su guía ya está entera en /ayuda.
  if (guide.audience !== "residents") redirect(GUIDE_PATH);

  return (
    <>
      {guide.sections.length > 1 && (
        <nav aria-label="Contenido de la guía" className="rounded-2xl border border-border p-5">
          <p className="mb-2 font-semibold">En esta guía</p>
          <ul className="grid gap-1 sm:grid-cols-2">
            {guide.sections.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline"
                >
                  {section.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <div className="space-y-4">
        {guide.sections.map((section) => (
          <GuideSectionCard key={section.id} {...section} hrefLabel={section.linkText} />
        ))}
      </div>
    </>
  );
}
