import type { Metadata } from "next";
import localFont from "next/font/local";
import Image from "next/image";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getPublicPrivacyNotice } from "@/lib/data";
import { PRIVACY_PATH, controllerLabel } from "@/lib/privacy";
import { monthsLabel } from "@/lib/retention";
import { fullCommunityName } from "@/lib/site-name";
import { BrandMark } from "@/components/brand/BrandMark";
import { Container } from "@/components/layout/Container";
import { PrintButton } from "@/components/privacy/PrintButton";
import { QrCode } from "@/components/ui/QrCode";
import { ShieldCheckIcon } from "@/components/ui/icons";
import { Skeleton, SkeletonPage } from "@/components/ui/Skeleton";

/** La misma letra de los PDF (guías y resumen para la asamblea): el cartel es otro de los impresos del condominio. */
const posterFont = localFont({
  src: [
    { path: "../../../assets/fuentes-pdf/Figtree-Regular.ttf", weight: "400" },
    { path: "../../../assets/fuentes-pdf/Figtree-SemiBold.ttf", weight: "600" },
    { path: "../../../assets/fuentes-pdf/Figtree-Bold.ttf", weight: "700" },
  ],
});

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
  const { cover, mark } = site.branding;
  const fullName = fullCommunityName(site.kind, site.name);
  const url = `${site.url}${PRIVACY_PATH}`;
  return (
    // * `print-color-adjust`: el navegador imprime la franja y el recuadro, que son fondos.
    <article
      className={`${posterFont.className} relative flex w-full flex-col items-center gap-6 overflow-hidden rounded-3xl border-2 border-primary bg-background pb-8 [print-color-adjust:exact] print:break-inside-avoid`}
    >
      <div className="flex w-full justify-center bg-primary px-8 py-8 text-primary-foreground print:py-6">
        {cover ? (
          <Image src={cover} alt={fullName} width={917} height={575} unoptimized priority className="h-auto w-64" />
        ) : (
          <div className="flex flex-col items-center gap-3">
            {mark && <BrandMark src={mark} className="h-20 w-20 bg-primary-foreground" />}
            <p className="text-2xl font-semibold">{fullName}</p>
          </div>
        )}
      </div>
      <div className="absolute top-4 right-4 text-primary-foreground">
        <PrintButton label="Imprimir cartel" />
      </div>
      <div className="flex flex-col items-center gap-5 px-8">
        <h1 className="flex items-center gap-3 text-4xl font-bold tracking-tight text-primary">
          <ShieldCheckIcon aria-hidden className="h-11 w-11 shrink-0" />
          Tus datos en la caseta
        </h1>
        <p className="text-xl">
          Registramos el nombre, RUT o documento, teléfono y patente de cada visita solo para controlar el acceso y por
          la seguridad del condominio. Se borran solos a los {monthsLabel(notice.retention.visitors)}.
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
        <div className="flex w-full flex-col items-center gap-4 rounded-2xl bg-primary/12 p-6">
          <QrCode value={url} label="QR del aviso de privacidad" className="max-w-56" />
          <p className="text-lg">
            Lee el aviso completo
            <br />
            <span className="text-base font-semibold">{url.replace(/^https?:\/\//, "")}</span>
          </p>
        </div>
      </div>
    </article>
  );
}
