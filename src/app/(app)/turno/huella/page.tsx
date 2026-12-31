import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getConciergeRoster, getConciergeShift, getEnabledFeatures } from "@/lib/data";
import { PASSKEY_POLL_MS } from "@/lib/concierge-passkeys";
import { demoMode } from "@/lib/demo-mode";
import { CONCIERGE_SHIFT_HREF } from "@/lib/navigation";
import { getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { qrLogo } from "@/app/qr-logo";
import { RegisterFingerprint } from "@/components/concierge/RegisterFingerprint";
import { Alert } from "@/components/ui/Alert";
import { FingerprintIcon } from "@/components/ui/icons";
import { KeptScreen } from "@/components/ui/KeepScreen";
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
        <h1 className="text-3xl font-bold tracking-tight lg:text-4xl">Registra tu huella</h1>
        <p className="mt-2 text-lg text-muted">La próxima vez entras con tu huella, sin el PIN.</p>
      </header>
      <Suspense
        fallback={
          <>
            <KeptScreen />
            <FingerprintSkeleton />
          </>
        }
      >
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
      {entry?.hasPasskey && (
        <Alert severity="info">
          Ya tienes tu huella registrada. Si cambiaste de celular, registra la del nuevo: reemplaza a la anterior.
        </Alert>
      )}
      <RegisterFingerprint
        conciergeId={shift.conciergeId}
        name={shift.name}
        skipHref="/"
        start={startPasskeyAction}
        poll={pollPasskeyAction}
        pollMs={PASSKEY_POLL_MS}
        logo={qrLogo}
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
