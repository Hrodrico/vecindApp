import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getConciergeShift, getPublicPrivacyNotice } from "@/lib/data";
import { PRIVACY_PATH, controllerLabel } from "@/lib/privacy";
import { getSessionForPrivacyNotice, privacyNoticePending } from "@/lib/session";
import { PrivacyAcknowledgeForm } from "@/components/privacy/PrivacyAcknowledgeForm";
import { buttonClass } from "@/components/ui/button-styles";
import { ShieldCheckIcon } from "@/components/ui/icons";
import { KeptScreen } from "@/components/ui/KeepScreen";
import { Skeleton, SkeletonPage } from "@/components/ui/Skeleton";
import { readPrivacyNoticeAction } from "../actions";

export const metadata: Metadata = {
  title: "Protección de datos personales",
};

/**
 * Resumen del aviso de privacidad que cada persona ve una vez al entrar, y cada conserje en su primer turno (y de nuevo
 * si el aviso cambia): getSession()
 * la trae aquí. La casilla y "Entendido" dejan constancia de que se le informó; no es un consentimiento.
 */
export default function PrivacyNoticePage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-5 px-4 py-16">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/12 text-primary">
        <ShieldCheckIcon className="h-8 w-8" />
      </span>
      <p className="text-sm font-semibold tracking-wider text-accent-text uppercase">{site.shortName}</p>
      <h1 className="text-center text-3xl font-bold tracking-tight">Protección de datos personales</h1>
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
  if (!(await privacyNoticePending(resident))) redirect("/");
  // * En la caseta lo lee el conserje de turno: dice a quién le toca y habla de sus datos, no de una vivienda.
  const shift = resident.role === "concierge" ? await getConciergeShift() : null;

  return (
    <div className="flex w-full max-w-lg flex-col gap-5">
      {shift && (
        <p className="text-center">
          <strong>{shift.name}</strong>, lee esto antes de seguir.
        </p>
      )}
      <ul className="list-disc space-y-2 pl-6">
        {shift ? (
          <>
            <li>
              Guardamos tu nombre, tu RUT, tu PIN (cifrado) y tus turnos para saber quién registró cada visita o
              encomienda.
            </li>
            <li>
              Solo la administración ve las horas y los turnos que haces en el mes. Si usas tu huella, queda en tu
              celular: la app nunca la recibe.
            </li>
          </>
        ) : (
          <>
            <li>
              Guardamos tu nombre, RUT, correo, celular, vivienda y patentes para administrar el condominio y avisarte
              de lo que te corresponde.
            </li>
            <li>La caseta registra a tus visitas por la seguridad de todos.</li>
          </>
        )}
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
