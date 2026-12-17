import type { Metadata } from "next";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getPublicPrivacyNotice } from "@/lib/data";
import { PRIVACY_PATH, controllerLabel } from "@/lib/privacy";
import { monthsLabel } from "@/lib/retention";
import { Container } from "@/components/layout/Container";
import { PrintButton } from "@/components/privacy/PrintButton";
import { QrCode } from "@/components/ui/QrCode";
import { ShieldCheckIcon } from "@/components/ui/icons";
import { Skeleton, SkeletonPage } from "@/components/ui/Skeleton";

export const metadata: Metadata = {
  title: "Cartel de privacidad",
};

/**
 * Cartel para pegar en la caseta: informa a las visitas, que no usan la app, qué se registra de ellas y les lleva
 * con un QR al aviso completo. Se imprime desde Administración → Privacidad.
 */
export default function PrivacyPosterPage() {
  return (
    <main className="flex-1 py-10 print:py-0">
      <Container width="2xl" className="flex flex-col items-center gap-6 text-center">
        <Suspense
          fallback={
            <SkeletonPage>
              <Skeleton className="h-96 w-full" />
            </SkeletonPage>
          }
        >
          <Poster />
        </Suspense>
      </Container>
    </main>
  );
}

async function Poster() {
  const notice = await getPublicPrivacyNotice();
  const url = `${site.url}${PRIVACY_PATH}`;
  return (
    <article className="relative flex w-full flex-col items-center gap-6 rounded-3xl border-2 border-border p-8 print:border-0 print:p-0">
      <div className="absolute top-4 right-4">
        <PrintButton label="Imprimir cartel" />
      </div>
      <ShieldCheckIcon className="h-14 w-14 text-primary" />
      <div className="space-y-1">
        <p className="text-lg font-semibold tracking-wider text-accent-text uppercase">{site.shortName}</p>
        <h1 className="text-4xl font-bold tracking-tight">Tus datos en la caseta</h1>
      </div>
      <p className="text-xl">
        Registramos el nombre, RUT o documento, teléfono y patente de cada visita solo para controlar el acceso y por la
        seguridad del condominio. Se borran solos a los {monthsLabel(notice.retention.visitors)}.
      </p>
      <p className="text-lg text-muted">
        Responsable: {controllerLabel(notice, site.name)}.
        {notice.contactEmail && (
          <>
            {" "}
            Para ver, corregir o borrar tus datos: <strong className="text-foreground">{notice.contactEmail}</strong>
          </>
        )}
      </p>
      <QrCode value={url} label="QR del aviso de privacidad" className="max-w-56" />
      <p className="text-lg">
        Lee el aviso completo
        <br />
        <span className="text-base font-semibold">{url.replace(/^https?:\/\//, "")}</span>
      </p>
    </article>
  );
}
