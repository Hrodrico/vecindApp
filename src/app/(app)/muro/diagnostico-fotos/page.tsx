import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { demoMode } from "@/lib/demo-mode";
import { moduleHrefs } from "@/lib/navigation";
import { site } from "@/lib/site";
import { Container } from "@/components/layout/Container";
import { BackLink } from "@/components/ui/BackLink";
import { PhotoDiagnostics } from "@/components/wall/PhotoDiagnostics";

export const metadata: Metadata = {
  title: "Diagnóstico de fotos",
};

/**
 * * Solo en modo demo (desarrollo, E2E y la demo publicada): prueba la compresión de fotos en un celular real
 * * sin subir nada. Las fotos no salen del navegador.
 */
export default function PhotoDiagnosticsPage() {
  if (!demoMode || !site.modules.wall) notFound();

  return (
    <Container className="space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href={moduleHrefs.wall} to={`el ${site.labels.wall.toLowerCase()}`} />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Diagnóstico de fotos</h1>
        <p className="mt-1 text-muted">
          Comprime fotos como al publicar en el muro, sin subirlas: muestra el peso, el codificador y cuánto demora.
        </p>
      </header>
      <PhotoDiagnostics rules={site.wall} />
    </Container>
  );
}
