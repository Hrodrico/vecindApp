import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { certificateValid, isCertificateCode, longDate } from "@/lib/certificates";
import { verifyResidenceCertificate } from "@/lib/data";
import { BrandMark } from "@/components/brand/BrandMark";
import { Alert } from "@/components/ui/Alert";
import { FileTextIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/Skeleton";

export const metadata: Metadata = {
  title: "Verificar certificado de residencia",
  robots: { index: false, follow: false },
};

// * Cache Components exige al menos un parámetro; los demás se resuelven por petición.
export function generateStaticParams() {
  return [{ codigo: "_" }];
}

/**
 * Lo que abre el QR del certificado en PDF: pública y sin sesión (la lee quien recibe el certificado, ej: la
 * municipalidad). Confirma que la app lo emitió y muestra solo folio, vivienda, nombres y fechas, nunca el RUT.
 */
export default function VerifyCertificatePage({ params }: PageProps<"/certificado/[codigo]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      {/* * El símbolo del condominio: quien escanea reconoce de inmediato de dónde viene. */}
      {site.branding.mark ? (
        <BrandMark src={site.branding.mark} className="h-20 w-20 bg-primary" />
      ) : (
        <span
          aria-hidden
          className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/12 text-primary"
        >
          <FileTextIcon className="h-8 w-8" />
        </span>
      )}
      <p className="text-sm font-semibold tracking-wider text-accent-text uppercase">{site.shortName}</p>
      <h1 className="text-3xl font-bold tracking-tight">Certificado de residencia</h1>
      <Suspense fallback={<Skeleton className="h-40 w-full rounded-2xl" />}>
        <VerifyContent params={params} />
      </Suspense>
    </main>
  );
}

async function VerifyContent({ params }: Pick<PageProps<"/certificado/[codigo]">, "params">) {
  await connection();
  const { codigo } = await params;
  const code = codigo.trim().toLowerCase();
  const certificate = isCertificateCode(code) ? await verifyResidenceCertificate(code) : null;
  if (!certificate)
    return (
      <div className="w-full">
        <Alert severity="warning">
          <p className="font-semibold">No encontramos este certificado</p>
          <p className="mt-0.5">
            Revisa que el enlace esté completo. Un certificado antiguo puede ya no estar en el registro.
          </p>
        </Alert>
      </div>
    );
  const valid = certificateValid(certificate.expiresAt, new Date());
  const date = (iso: string) => longDate(new Date(iso), site.locale, site.timeZone);
  return (
    <div className="w-full space-y-4 text-left">
      <Alert severity={valid ? "info" : "warning"}>
        <p className="font-semibold">
          {valid ? "Certificado auténtico y vigente" : "Certificado auténtico, pero vencido"}
        </p>
        <p className="mt-0.5">
          Lo emitió la app de {certificate.communityName}.{" "}
          {valid ? `Vale hasta el ${date(certificate.expiresAt)}.` : `Venció el ${date(certificate.expiresAt)}.`}
        </p>
      </Alert>
      <dl className="space-y-2 rounded-2xl bg-surface p-4">
        <div>
          <dt className="font-semibold">Folio</dt>
          <dd>{certificate.folio}</dd>
        </div>
        <div>
          <dt className="font-semibold">Vivienda</dt>
          <dd>{certificate.unitLabel}</dd>
        </div>
        <div>
          <dt className="font-semibold">{certificate.names.length > 1 ? "Personas" : "Persona"}</dt>
          {certificate.names.map((name) => (
            <dd key={name}>{name}</dd>
          ))}
        </div>
        <div>
          <dt className="font-semibold">Emitido</dt>
          <dd>{date(certificate.issuedAt)}</dd>
        </div>
      </dl>
      <p className="text-sm text-muted">
        Compara estos datos con el PDF que recibiste: si no coinciden, el documento fue alterado.
      </p>
    </div>
  );
}
