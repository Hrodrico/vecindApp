import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getPrivacyReadSummary, getPublicPrivacyNotice } from "@/lib/data";
import {
  MAX_CONTROLLER_NAME,
  PRIVACY_NOTICE_VERSION,
  PRIVACY_PATH,
  PRIVACY_POSTER_PATH,
  controllerLabel,
  noticeDate,
} from "@/lib/privacy";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { PrivacyContactForm } from "@/components/privacy/PrivacyContactForm";
import { Alert } from "@/components/ui/Alert";
import { BackLink } from "@/components/ui/BackLink";
import { PageTools } from "@/components/ui/PageTools";
import { PrinterIcon, ShieldCheckIcon } from "@/components/ui/icons";
import { SkeletonForm, SkeletonPage } from "@/components/ui/Skeleton";
import { setPrivacyContactAction } from "./actions";

export const metadata: Metadata = {
  title: "Aviso de privacidad",
};

/** Responsable de los datos, cuántos leyeron el aviso y el cartel de la caseta (administración y super administrador). */
export default function PrivacyAdminPage() {
  return (
    <Container width="2xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href="/administracion" to="Administración" />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Aviso de privacidad</h1>
        <p className="mt-1 text-muted">
          Lo que informa la app sobre los datos personales. Los plazos se eligen en Plazos de conservación.
        </p>
        <div className="mt-3">
          <PageTools
            label="Aviso de privacidad"
            items={[
              { href: PRIVACY_PATH, label: "Ver el aviso", icon: <ShieldCheckIcon />, newTab: true },
              { href: PRIVACY_POSTER_PATH, label: "Cartel para la caseta", icon: <PrinterIcon />, newTab: true },
            ]}
          />
        </div>
      </header>
      <Suspense
        fallback={
          <SkeletonPage>
            <SkeletonForm fields={2} />
          </SkeletonPage>
        }
      >
        <PrivacyAdminContent />
      </Suspense>
    </Container>
  );
}

async function PrivacyAdminContent() {
  const { resident } = await getSession();
  if (!can(resident, "retention:manage")) notFound();
  const [notice, summary] = await Promise.all([
    getPublicPrivacyNotice(),
    getPrivacyReadSummary(PRIVACY_NOTICE_VERSION),
  ]);

  return (
    <div className="space-y-6">
      <section aria-labelledby="lectura" className="space-y-2 rounded-2xl bg-surface p-4">
        <h2 id="lectura" className="font-semibold">
          Lo leyeron {summary.read} de {summary.total} personas
        </h2>
        <p className="text-sm text-muted">
          Cada persona lo ve una vez al entrar y queda registrado cuándo. Versión vigente desde el{" "}
          {noticeDate(site.locale)}.
        </p>
        <p className="text-sm">
          {summary.concierges.total > 0 ? (
            <>
              <span className="font-semibold">Personal de la caseta:</span> {summary.concierges.read} de{" "}
              {summary.concierges.total}. Cada uno lo lee en su primer turno.
            </>
          ) : (
            "La caseta no cuenta: su cuenta es compartida. Con el conserje de turno encendido, lo lee cada uno."
          )}
        </p>
      </section>
      {!notice.contactEmail && (
        <Alert severity="warning">
          Falta el correo para ejercer los derechos: la ley pide publicarlo. Mientras tanto, el aviso dice que se pida a
          la administración.
        </Alert>
      )}
      <PrivacyContactForm
        controllerName={notice.controllerName}
        contactEmail={notice.contactEmail}
        defaultController={controllerLabel({ controllerName: null, contactEmail: null }, site.name)}
        maxName={MAX_CONTROLLER_NAME}
        action={setPrivacyContactAction}
      />
    </div>
  );
}
