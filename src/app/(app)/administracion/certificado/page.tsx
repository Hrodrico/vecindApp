import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { site } from "@/lib/site";
import {
  certificatePersonLine,
  certificateReady,
  certificateValid,
  DEFAULT_VALIDITY_DAYS,
  displayRut,
  issuerComplete,
  MAX_CERTIFICATE_IMAGE_BYTES,
  MAX_VALIDITY_DAYS,
  LOGO_MAX_WIDTH,
  LOGO_TEXTS,
  MIN_VALIDITY_DAYS,
  SIGNATURE_MAX_WIDTH,
  SIGNATURE_TEXTS,
} from "@/lib/certificates";
import {
  getCertificateIssuer,
  getCertificateLogo,
  getCertificateSignature,
  getEnabledFeatures,
  getIssuedCertificates,
} from "@/lib/data";
import { can } from "@/lib/roles";
import { getNow, getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { CertificateIssuerForm } from "@/components/requests/CertificateIssuerForm";
import { CertificateImageForm } from "@/components/requests/CertificateImageForm";
import { IssuedCertificateList } from "@/components/requests/IssuedCertificateList";
import { Alert } from "@/components/ui/Alert";
import { BackLink } from "@/components/ui/BackLink";
import { ChevronDownIcon } from "@/components/ui/icons";
import { SkeletonForm, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { notificationDate } from "../../notificaciones/view";
import {
  removeCertificateLogoAction,
  removeCertificateSignatureAction,
  setCertificateIssuerAction,
  setCertificateLogoAction,
  setCertificateSignatureAction,
} from "./actions";

export const metadata: Metadata = {
  title: "Certificado de residencia",
};

/** Cuántos certificados emitidos se muestran: los más recientes. */
const RECENT = 30;

/** Lo que lleva el PDF del certificado (empresa, representante, comunidad y firma) y los emitidos. Administración. */
export default function CertificateAdminPage() {
  if (!site.modules.maintenance || !site.features.residenceCertificatePdf) notFound();
  return (
    <Container width="2xl" className="space-y-6 py-6 lg:py-10">
      <header className="space-y-3">
        <BackLink href="/administracion" to="Administración" />
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Certificado de residencia</h1>
        <p className="text-muted">
          Lo que lleva el PDF que descargan los vecinos. Son datos reales: solo los ve la administración.
        </p>
      </header>
      <Suspense
        fallback={
          <SkeletonPage>
            <SkeletonSection card>
              <SkeletonForm fields={6} />
            </SkeletonSection>
            <SkeletonSection card>
              <SkeletonList rows={3} />
            </SkeletonSection>
          </SkeletonPage>
        }
      >
        <CertificateAdminContent />
      </Suspense>
    </Container>
  );
}

async function CertificateAdminContent() {
  const { resident } = await getSession();
  if (!can(resident, "certificates:manage")) notFound();
  const [issuer, signature, logo, issued, features, now] = await Promise.all([
    getCertificateIssuer(),
    getCertificateSignature(),
    getCertificateLogo(),
    getIssuedCertificates(RECENT),
    getEnabledFeatures(),
    getNow(),
  ]);
  const ready = certificateReady(issuer, signature);
  const enabled = features.residenceCertificate && features.residenceCertificatePdf;

  return (
    <div className="space-y-6">
      {!ready ? (
        <Alert severity={enabled ? "warning" : "info"}>
          {enabled ? (
            "El certificado en PDF está encendido, pero faltan datos o la firma: los vecinos aún no pueden descargarlo."
          ) : (
            <>
              Completa los datos y la firma, y luego enciende “Certificado en PDF” en
              <ToggleWhere />
            </>
          )}
        </Alert>
      ) : (
        !enabled && (
          <Alert severity="info">
            Todo listo. Para que los vecinos lo descarguen, enciende “Certificado en PDF” en
            <ToggleWhere />
          </Alert>
        )
      )}

      <SettingsCard
        id="emisor"
        title="Quién lo emite"
        summary={
          issuerComplete(issuer)
            ? `${issuer.companyName} · vale ${issuer.validityDays} días`
            : "Faltan datos de la empresa o de la comunidad."
        }
        open={!issuerComplete(issuer)}
      >
        <CertificateIssuerForm
          issuer={issuer}
          ruts={
            issuer && {
              companyRut: displayRut(issuer.companyRut),
              representativeRut: displayRut(issuer.representativeRut),
              communityRut: displayRut(issuer.communityRut),
            }
          }
          defaultValidityDays={DEFAULT_VALIDITY_DAYS}
          minValidityDays={MIN_VALIDITY_DAYS}
          maxValidityDays={MAX_VALIDITY_DAYS}
          action={setCertificateIssuerAction}
        />
      </SettingsCard>

      <SettingsCard
        id="firma"
        title="Firma del representante legal"
        summary={signature ? "Firma cargada." : "Aún no hay una firma: sin ella el PDF no se emite."}
        open={!signature}
      >
        <CertificateImageForm
          image={signature}
          texts={SIGNATURE_TEXTS}
          maxWidth={SIGNATURE_MAX_WIDTH}
          maxBytes={MAX_CERTIFICATE_IMAGE_BYTES}
          saveAction={setCertificateSignatureAction}
          removeAction={removeCertificateSignatureAction}
        />
      </SettingsCard>

      {/* * Opcional: parte cerrada aunque falte, porque sin él el certificado se emite igual. */}
      <SettingsCard
        id="logo"
        title="Logo de la administración"
        summary={logo ? "Logo cargado: va arriba a la derecha del PDF." : "Opcional: sin logo, el PDF sale igual."}
        open={false}
      >
        <CertificateImageForm
          image={logo}
          texts={LOGO_TEXTS}
          maxWidth={LOGO_MAX_WIDTH}
          maxBytes={MAX_CERTIFICATE_IMAGE_BYTES}
          saveAction={setCertificateLogoAction}
          removeAction={removeCertificateLogoAction}
        />
      </SettingsCard>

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
    </div>
  );
}

/** Dónde está el interruptor, en su propia línea: la ruta no se corta entre dos líneas. */
function ToggleWhere() {
  return <span className="block">Administración → Módulos → {site.labels.maintenance}.</span>;
}

/**
 * * Tarjeta que se contrae con el chevron: completa, parte cerrada y dice qué tiene; con algo pendiente, abierta.
 * * Al guardar lo que faltaba, se cierra sola (la página se vuelve a armar ya completa).
 */
function SettingsCard({
  id,
  title,
  summary,
  open,
  children,
}: {
  id: string;
  title: string;
  summary: string;
  open: boolean;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <details open={open} className="group/card rounded-3xl bg-surface">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-3xl p-4 sm:px-6 [&::-webkit-details-marker]:hidden">
          <span>
            <h2 id={id} className="text-lg font-semibold">
              {title}
            </h2>
            <span className="block text-sm text-muted">{summary}</span>
          </span>
          <ChevronDownIcon
            aria-hidden
            className="h-6 w-6 shrink-0 transition-transform duration-200 group-open/card:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <div className="space-y-4 px-4 pb-6 sm:px-6">{children}</div>
      </details>
    </section>
  );
}
