import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getConciergeRoster, getConciergeShift, getEnabledFeatures } from "@/lib/data";
import { PASSKEY_POLL_MS } from "@/lib/concierge-passkeys";
import { demoMode } from "@/lib/demo-mode";
import { CONCIERGE_SHIFT_HREF } from "@/lib/navigation";
import { getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { RegisterFingerprint } from "@/components/concierge/RegisterFingerprint";
import { Alert } from "@/components/ui/Alert";
import { FingerprintIcon } from "@/components/ui/icons";
import { Skeleton, SkeletonForm, SkeletonPage } from "@/components/ui/Skeleton";
import { pollPasskeyAction, startPasskeyAction } from "../actions";

export const metadata: Metadata = {
  title: "Registrar mi huella",
};

/**
 * Registrar la huella del conserje de turno, en su propio celular: llega aquí después de identificarse con su PIN
 * (si aún no la tiene) o desde el menú de la cuenta. Pantalla enfocada, como el turno (FOCUS_PATHS en el layout).
 */
export default function FingerprintPage() {
  return (
    <Container width="xl" className="space-y-6 py-6 lg:py-12">
      <header className="text-center">
        <span
          aria-hidden
          className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-primary/12 text-primary"
        >
          <FingerprintIcon className="h-7 w-7" />
        </span>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Registra tu huella</h1>
        <p className="mt-1 text-muted">
          La próxima vez te identificas con la huella o el Face ID de tu celular, sin escribir el PIN.
        </p>
      </header>
      <Suspense fallback={<FingerprintSkeleton />}>
        <FingerprintContent />
      </Suspense>
    </Container>
  );
}

async function FingerprintContent() {
  const [{ resident }, features] = await Promise.all([getSession(), getEnabledFeatures()]);
  if (resident.role !== "concierge") notFound();
  if (!features.conciergeFingerprint) redirect("/");
  const shift = await getConciergeShift();
  // * Registrarla exige haberse identificado antes con el PIN en este equipo.
  if (!shift) redirect(CONCIERGE_SHIFT_HREF);
  const entry = (await getConciergeRoster()).find((item) => item.id === shift.conciergeId);

  return (
    <div className="space-y-6">
      <ul className="space-y-1 text-sm text-muted">
        <li>Tu huella nunca sale de tu celular: la app guarda solo una llave para reconocerlo.</li>
        <li>Necesitas tu celular con huella, Face ID o bloqueo de pantalla.</li>
        <li>El PIN sigue sirviendo si algún día la huella falla.</li>
      </ul>
      {entry?.hasPasskey && (
        <Alert severity="info">
          Ya registraste tu huella. Si cambiaste de celular, registra la nueva: reemplaza a la anterior.
        </Alert>
      )}
      <RegisterFingerprint
        conciergeId={shift.conciergeId}
        name={shift.name}
        replaces={Boolean(entry?.hasPasskey)}
        skipHref="/"
        start={startPasskeyAction}
        poll={pollPasskeyAction}
        pollMs={PASSKEY_POLL_MS}
        showLink={demoMode}
      />
    </div>
  );
}

function FingerprintSkeleton() {
  return (
    <SkeletonPage>
      <Skeleton className="h-6 w-40 rounded-lg" />
      <SkeletonForm />
    </SkeletonPage>
  );
}
