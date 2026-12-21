import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { certificatePersonLine, certificateValid } from "@/lib/certificates";
import { getEnabledFeatures, getHousehold, getIssuedCertificates } from "@/lib/data";
import { can } from "@/lib/roles";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { IssuedCertificateList } from "@/components/requests/IssuedCertificateList";
import { ResidenceCertificateForm } from "@/components/requests/ResidenceCertificateForm";
import { SkeletonForm, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { notificationDate } from "../../notificaciones/view";
import { CERTIFICATE_TITLE, REQUESTS_HREF } from "../view";
import { downloadResidenceCertificateAction, requestResidenceCertificateAction } from "./actions";
import { BackLink } from "@/components/ui/BackLink";
import { Alert } from "@/components/ui/Alert";

export const metadata: Metadata = {
  title: CERTIFICATE_TITLE,
};

/** Cuántos certificados emitidos se cargan para buscar: los más recientes. */
const RECENT = 200;

/** Certificado de residencia: para quién y para qué; la app lo envía a la administración ya escrito. */
export default function ResidenceCertificatePage() {
  if (!site.modules.maintenance || !site.features.residenceCertificate) notFound();
  return (
    <Container width="2xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href={REQUESTS_HREF} to={site.labels.maintenance} />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">{CERTIFICATE_TITLE}</h1>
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
  // * Los emitidos los ve solo la administración (y el super administrador), con o sin vivienda.
  const manage = site.features.residenceCertificatePdf && can(resident, "certificates:manage");
  if (!unit && !manage) {
    return (
      <Alert severity="info" role="status">
        El certificado se pide para una vivienda y tu perfil no tiene una.
      </Alert>
    );
  }
  return (
    <>
      {unit && (
        <CertificateRequest
          residentId={resident.id}
          residentName={resident.name}
          unit={unit}
          pdf={features.residenceCertificatePdf}
          now={now}
        />
      )}
      {manage && <IssuedCertificates now={now} />}
    </>
  );
}

async function CertificateRequest({
  residentId,
  residentName,
  unit,
  pdf,
  now,
}: {
  residentId: string;
  residentName: string;
  unit: { id: string; label: string };
  pdf: boolean;
  now: Date;
}) {
  const rules = site.residenceCertificate;
  return (
    <section aria-label="Pedir el certificado" className="space-y-4 rounded-3xl bg-surface p-4 sm:p-6">
      <p className="text-muted">Para ti o para alguien de tu vivienda.</p>
      <ResidenceCertificateForm
        household={await getHousehold(unit.id)}
        selfId={residentId}
        purposes={rules.purposes}
        preview={{
          template: rules.template,
          communityName: site.name,
          unitLabel: unit.label,
          requesterName: residentName,
          locale: site.locale,
          timeZone: site.timeZone,
          now: now.toISOString(),
        }}
        action={requestResidenceCertificateAction}
        pdf={pdf ? { action: downloadResidenceCertificateAction } : undefined}
      />
    </section>
  );
}

/** Registro de los emitidos en PDF, para buscar por vivienda: solo la administración y el super administrador. */
async function IssuedCertificates({ now }: { now: Date }) {
  const issued = await getIssuedCertificates(RECENT);
  return (
    <section aria-labelledby="emitidos" className="space-y-4 rounded-3xl bg-surface p-4 sm:p-6">
      <div>
        <h2 id="emitidos" className="text-lg font-semibold">
          Certificados emitidos
        </h2>
        <p className="text-sm text-muted">
          Los {RECENT} más recientes. Cada uno se puede verificar con el QR de su PDF mientras se conserve.
        </p>
      </div>
      <IssuedCertificateList
        items={issued.map((certificate) => ({
          id: certificate.id,
          folio: certificate.folio,
          unitLabel: certificate.unitLabel,
          people: certificate.people.map(certificatePersonLine),
          purpose: certificate.purpose,
          requestedBy: certificate.requestedBy,
          issuedLabel: notificationDate(certificate.issuedAt),
          expiresLabel: notificationDate(certificate.expiresAt),
          valid: certificateValid(certificate.expiresAt, now),
        }))}
      />
    </section>
  );
}
