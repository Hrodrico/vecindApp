import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getEnabledFeatures, getHousehold } from "@/lib/data";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { ResidenceCertificateForm } from "@/components/requests/ResidenceCertificateForm";
import { SkeletonForm, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { CERTIFICATE_TITLE, REQUESTS_HREF } from "../view";
import { downloadResidenceCertificateAction, requestResidenceCertificateAction } from "./actions";
import { BackLink } from "@/components/ui/BackLink";
import { Alert } from "@/components/ui/Alert";

export const metadata: Metadata = {
  title: CERTIFICATE_TITLE,
};

/** Certificado de residencia: para quién y para qué; la app lo envía a la administración ya escrito. */
export default function ResidenceCertificatePage() {
  if (!site.modules.maintenance || !site.features.residenceCertificate) notFound();
  return (
    <Container width="2xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href={REQUESTS_HREF} to={site.labels.maintenance} />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">{CERTIFICATE_TITLE}</h1>
        <p className="mt-1 text-muted">Para ti o para alguien de tu vivienda.</p>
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
    getVisibleModules(),
    getEnabledFeatures(),
    getNow(),
  ]);
  if (!modules.maintenance || !features.residenceCertificate) {
    return (
      <Alert severity="info" role="status">
        El certificado de residencia está desactivado por la administración.
      </Alert>
    );
  }
  const { resident, unit } = session;
  if (!unit) {
    return (
      <Alert severity="info" role="status">
        El certificado se pide para una vivienda y tu perfil no tiene una.
      </Alert>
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
        pdf={features.residenceCertificatePdf ? { action: downloadResidenceCertificateAction } : undefined}
      />
    </section>
  );
}
