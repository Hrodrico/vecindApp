import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getPublicPrivacyNotice } from "@/lib/data";
import { PRIVACY_PATH, controllerLabel, mustReadPrivacyNotice } from "@/lib/privacy";
import { getSessionForPrivacyNotice } from "@/lib/session";
import { PrivacyAcknowledgeForm } from "@/components/privacy/PrivacyAcknowledgeForm";
import { buttonClass } from "@/components/ui/button-styles";
import { ShieldCheckIcon } from "@/components/ui/icons";
import { KeptScreen } from "@/components/ui/KeepScreen";
import { Skeleton, SkeletonPage } from "@/components/ui/Skeleton";
import { readPrivacyNoticeAction } from "../actions";

export const metadata: Metadata = {
  title: "Tus datos",
};

/**
 * Resumen del aviso de privacidad que cada persona ve una vez al entrar (y de nuevo si el aviso cambia): getSession()
 * la trae aquí. La casilla y "Entendido" dejan constancia de que se le informó; no es un consentimiento.
 */
export default function PrivacyNoticePage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-5 px-4 py-16">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/12 text-primary">
        <ShieldCheckIcon className="h-8 w-8" />
      </span>
      <p className="text-sm font-semibold tracking-wider text-accent-text uppercase">{site.shortName}</p>
      <h1 className="text-center text-3xl font-bold tracking-tight">Tus datos en la app</h1>
      <Suspense
        fallback={
          <>
            <KeptScreen />
            <SkeletonPage>
              <Skeleton className="h-64 w-80" />
            </SkeletonPage>
          </>
        }
      >
        <PrivacySummary />
      </Suspense>
    </main>
  );
}

async function PrivacySummary() {
  const [{ resident }, notice] = await Promise.all([getSessionForPrivacyNotice(), getPublicPrivacyNotice()]);
  if (!mustReadPrivacyNotice(resident)) redirect("/");

  return (
    <div className="flex w-full max-w-lg flex-col gap-5">
      <ul className="list-disc space-y-2 pl-6">
        <li>
          Guardamos tu nombre, RUT, correo, celular, vivienda y patentes para administrar el condominio y avisarte de lo
          que te corresponde.
        </li>
        <li>La caseta registra a tus visitas por la seguridad de todos.</li>
        <li>
          Cada dato se borra solo pasado su plazo (de las copias de seguridad, hasta 3 meses después). No los usamos
          para publicidad ni los compartimos con terceros.
        </li>
        <li>
          Puedes pedir ver, corregir o borrar tus datos{" "}
          {notice.contactEmail ? (
            <>
              escribiendo a <strong>{notice.contactEmail}</strong>
            </>
          ) : (
            "a la administración"
          )}
          .
        </li>
      </ul>
      <p className="text-sm text-muted">Responsable: {controllerLabel(notice, site.name)}.</p>
      <PrivacyAcknowledgeForm
        action={readPrivacyNoticeAction}
        secondary={
          <Link
            href={PRIVACY_PATH}
            className={`${buttonClass("secondary", "md")} w-full whitespace-nowrap sm:flex-1`}
            target="_blank"
            rel="noopener"
          >
            Leer el aviso completo
            <span className="sr-only"> (se abre en otra pestaña)</span>
          </Link>
        }
      />
    </div>
  );
}
