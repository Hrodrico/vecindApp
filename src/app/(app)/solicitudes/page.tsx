import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ModuleOff } from "@/app/(app)/ModuleOff";
import { site } from "@/lib/site";
import { getEnabledFeatures } from "@/lib/data";
import { can } from "@/lib/roles";
import { getSession, getVisibleModules } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { ChevronRightIcon, FileTextIcon, WrenchIcon } from "@/components/ui/icons";
import { Skeleton, SkeletonPage } from "@/components/ui/Skeleton";
import { MAINTENANCE_HREF, MAINTENANCE_TITLE } from "./mantencion/view";
import { CERTIFICATE_HREF, CERTIFICATE_TITLE } from "./view";

export const metadata: Metadata = {
  title: site.labels.maintenance,
};

/** Solicitudes: la entrada a Mantención y al Certificado de residencia (si el condominio lo usa). */
export default function RequestsPage() {
  if (!site.modules.maintenance) notFound();
  return (
    <Container width="3xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{site.labels.maintenance}</h1>
        <p className="mt-1 text-muted">¿Qué necesitas pedir a la administración?</p>
      </header>
      <Suspense
        fallback={
          <SkeletonPage>
            <Skeleton className="h-24 rounded-3xl" />
            <Skeleton className="h-24 rounded-3xl" />
          </SkeletonPage>
        }
      >
        <RequestsContent />
      </Suspense>
    </Container>
  );
}

async function RequestsContent() {
  const [session, modules, features] = await Promise.all([getSession(), getVisibleModules(), getEnabledFeatures()]);
  if (!modules.maintenance) {
    return (
      <ModuleOff resident={session.resident}>
        {site.labels.maintenance} está desactivado por la administración.
      </ModuleOff>
    );
  }
  /**
   * * El certificado se pide para una vivienda; la administración (y el super administrador) entra igual, con o
   * * sin vivienda, a revisar los emitidos: el seguimiento va aquí y no en Administración, que es solo configurar.
   */
  const request = session.unit !== null;
  const manage = site.features.residenceCertificatePdf && can(session.resident, "certificates:manage");
  const certificate = features.residenceCertificate && (request || manage);
  const pdf = features.residenceCertificatePdf;
  const certificateDescription = !request
    ? "Los certificados emitidos: búscalos por vivienda, nombre o motivo."
    : pdf
      ? manage
        ? "Descárgalo para tu vivienda y revisa los emitidos."
        : "Descárgalo en PDF para ti o para alguien de tu vivienda."
      : "Pídelo para ti o para alguien de tu vivienda: le llega a la administración ya escrito.";
  return (
    <ul aria-label={site.labels.maintenance} className="space-y-3">
      <RequestCard
        href={MAINTENANCE_HREF}
        icon={<WrenchIcon className="h-8 w-8 shrink-0 text-primary" />}
        title={MAINTENANCE_TITLE}
        description="Reporta un problema de un espacio común o de tu vivienda y sigue su avance."
      />
      {certificate && (
        <RequestCard
          href={CERTIFICATE_HREF}
          icon={<FileTextIcon className="h-8 w-8 shrink-0 text-primary" />}
          title={CERTIFICATE_TITLE}
          description={certificateDescription}
        />
      )}
    </ul>
  );
}

function RequestCard({
  href,
  icon,
  title,
  description,
}: {
  href: string;
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex items-center gap-4 rounded-3xl border border-border bg-background p-5 transition hover:border-primary active:scale-[0.98] motion-reduce:active:scale-100"
      >
        {icon}
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-semibold">{title}</span>
          <span className="block text-sm text-muted">{description}</span>
        </span>
        <ChevronRightIcon className="h-6 w-6 shrink-0" />
      </Link>
    </li>
  );
}
