import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { site } from "@/lib/site";
import Link from "next/link";
import {
  certificateReady,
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
import { getCertificateIssuer, getCertificateLogo, getCertificateSignature, getEnabledFeatures } from "@/lib/data";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { CertificateIssuerForm } from "@/components/requests/CertificateIssuerForm";
import { CertificateImageForm } from "@/components/requests/CertificateImageForm";
import { Alert } from "@/components/ui/Alert";
import { BackLink } from "@/components/ui/BackLink";
import { ChevronDownIcon } from "@/components/ui/icons";
import { SkeletonForm, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { CERTIFICATE_HREF } from "../../solicitudes/view";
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

/** Lo que lleva el PDF del certificado: empresa, representante, comunidad, firma y logo. Administración. */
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
        <p className="text-sm text-muted">
          Los emitidos se buscan por vivienda en{" "}
          <Link href={CERTIFICATE_HREF} className="font-semibold text-primary underline">
            {site.labels.maintenance} → Certificado de residencia
          </Link>
          .
        </p>
      </header>
      <Suspense
        fallback={
          <SkeletonPage>
            <SkeletonSection card>
              <SkeletonForm fields={6} />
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
  const [issuer, signature, logo, features] = await Promise.all([
    getCertificateIssuer(),
    getCertificateSignature(),
    getCertificateLogo(),
    getEnabledFeatures(),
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
