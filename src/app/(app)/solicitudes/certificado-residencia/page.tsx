import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getEnabledFeatures, getEnabledModules, getHousehold } from "@/lib/data";
import { getNow, getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { ResidenceCertificateForm } from "@/components/requests/ResidenceCertificateForm";
import { ChevronLeftIcon } from "@/components/ui/icons";
import { SkeletonForm, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { CERTIFICATE_TITLE, REQUESTS_HREF } from "../view";
import { requestResidenceCertificateAction } from "./actions";

export const metadata: Metadata = {
  title: CERTIFICATE_TITLE,
};

/** Certificado de residencia: para quién y para qué; la app lo envía a la administración ya escrito. */
export default function ResidenceCertificatePage() {
  if (!site.modules.maintenance || !site.features.residenceCertificate) notFound();
  return (
    <Container className="max-w-2xl space-y-6 py-6 lg:py-10">
      <header>
        <Link
          href={REQUESTS_HREF}
          className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary"
        >
          <ChevronLeftIcon className="h-4 w-4" />
          Volver a {site.labels.maintenance}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">{CERTIFICATE_TITLE}</h1>
        <p className="mt-1 text-muted">Lo emite la administración y te responde a tu correo.</p>
      </header>
      <Suspense
        fallback={
          <SkeletonPage>
            <SkeletonSection card>
              <SkeletonForm fields={3} />
            </SkeletonSection>
          </SkeletonPage>
        }
      >
        <CertificateContent />
      </Suspense>
    </Container>
  );
}

async function CertificateContent() {
  const [session, modules, features, now] = await Promise.all([
    getSession(),
    getEnabledModules(),
    getEnabledFeatures(),
    getNow(),
  ]);
  if (!modules.maintenance || !features.residenceCertificate) {
    return (
      <p role="status" className="rounded-2xl border border-border bg-surface p-4">
        El certificado de residencia está desactivado por la administración.
      </p>
    );
  }
  const { resident, unit } = session;
  if (!unit) {
    return (
      <p role="status" className="rounded-2xl border border-border bg-surface p-4">
        El certificado se pide para una vivienda y tu perfil no tiene una.
      </p>
    );
  }
  const rules = site.residenceCertificate;
  return (
    <section aria-label="Pedir el certificado" className="rounded-3xl bg-surface p-4 sm:p-6">
      <ResidenceCertificateForm
        household={await getHousehold(unit.id)}
        selfId={resident.id}
        purposes={rules.purposes}
        preview={{
          template: rules.template,
          communityName: site.name,
          unitLabel: unit.label,
          requesterName: resident.name,
          locale: site.locale,
          timeZone: site.timeZone,
          now: now.toISOString(),
        }}
        action={requestResidenceCertificateAction}
      />
    </section>
  );
}
