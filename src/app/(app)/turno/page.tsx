import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import {
  getBoothTerm,
  getConciergeRoster,
  getConciergeSettings,
  getConciergeShift,
  getEnabledFeatures,
} from "@/lib/data";
import { boothText } from "@/lib/booth-terms";
import { CONCIERGE_LAST_COOKIE } from "@/lib/concierges";
import { PASSKEY_POLL_MS } from "@/lib/concierge-passkeys";
import { demoMode } from "@/lib/demo-mode";
import { formatMoment } from "@/lib/datetime";
import { getNow, getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { GoTo } from "@/components/layout/GoTo";
import { ConciergeForm } from "@/components/concierge/ConciergeForm";
import { qrLogo } from "@/app/qr-logo";
import { ShiftStartForm, type FingerprintOption, type RosterItem } from "@/components/concierge/ShiftStartForm";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Alert } from "@/components/ui/Alert";
import { EmptyState } from "@/components/ui/EmptyState";
import { BadgeIcon, ChevronRightIcon } from "@/components/ui/icons";
import { KeepScreen, KeptScreen } from "@/components/ui/KeepScreen";
import { Skeleton, SkeletonForm, SkeletonPage } from "@/components/ui/Skeleton";
import { BoothText } from "../booth-text";
import {
  pollPasskeyAction,
  registerReplacementAction,
  skipShiftAction,
  startPasskeyAction,
  startShiftAction,
} from "./actions";

// * Título neutro: la página es estática y el nombre (conserje o guardia) se lee por petición.
export const metadata: Metadata = {
  title: "Turno de la caseta",
};

/**
 * Turno de la caseta: quien empieza su turno elige su nombre y escribe su PIN; lo que registre la cuenta de
 * conserjería queda con su nombre hasta el próximo cambio de turno o hasta "Terminar mi turno". Es una pantalla
 * enfocada, sin menú (ver FOCUS_PATHS en el layout), como el ingreso de una caja: una sola tarea y una salida clara.
 */
export default function ShiftPage() {
  return (
    // * En computador, márgenes justos: con cuatro conserjes todo cabe sin bajar en un notebook.
    <Container width="5xl" className="space-y-6 py-6 lg:-mb-6 lg:space-y-4 lg:pt-4 lg:pb-0">
      <header className="text-center">
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">
          <BoothText>Turno de conserjería</BoothText>
        </h1>
        <p className="mt-1 text-muted">Al empezar tu turno, identifícate: así se sabe quién registró cada visita.</p>
      </header>
      <Suspense
        fallback={
          <>
            <KeptScreen />
            <ShiftSkeleton />
          </>
        }
      >
        <ShiftContent />
      </Suspense>
    </Container>
  );
}

async function ShiftContent() {
  const [{ resident }, features, now, term] = await Promise.all([
    getSession(),
    getEnabledFeatures(),
    getNow(),
    getBoothTerm(),
  ]);
  const t = (text: string) => boothText(text, term);
  if (resident.role !== "concierge" || !site.features.conciergeShift) notFound();
  if (!features.conciergeShift)
    return (
      <div className="space-y-4">
        <Alert severity="info">
          {t("El conserje de turno está apagado: no necesitas identificarte. Lo enciende la administración.")}
        </Alert>
        <ButtonLink href="/" className="min-h-11 w-full py-0 sm:w-auto">
          Ir al inicio
          <ChevronRightIcon className="h-4 w-4" />
        </ButtonLink>
      </div>
    );

  const [shift, roster, settings, jar] = await Promise.all([
    getConciergeShift(),
    getConciergeRoster(),
    getConciergeSettings(),
    cookies(),
  ]);

  // * Con el turno abierto no hay nada que hacer aquí: quién está y "Terminar mi turno" van en el menú de la cuenta.
  if (shift)
    return (
      <GoTo key={crypto.randomUUID()} href="/">
        <ShiftSkeleton />
      </GoTo>
    );

  const items: RosterItem[] = roster.map((item) => ({
    id: item.id,
    name: item.name,
    pending: item.pending,
    hasPin: item.hasPin,
    hasPasskey: item.hasPasskey,
    lockedLabel: item.lockedUntil
      ? `PIN bloqueado hasta ${formatMoment(new Date(item.lockedUntil), now, site.locale, site.timeZone)}`
      : undefined,
  }));
  // * Huella encendida: quien la registró se identifica con el QR y el PIN queda de respaldo.
  const fingerprint: FingerprintOption | undefined = features.conciergeFingerprint
    ? { start: startPasskeyAction, poll: pollPasskeyAction, pollMs: PASSKEY_POLL_MS, logo: qrLogo, showLink: demoMode }
    : undefined;
  // * "Sigo yo": quien trabajaba aquí y su turno se cerró por la hora (el relevo se atrasa) sigue con su PIN o su huella.
  const lastId = jar.get(CONCIERGE_LAST_COOKIE)?.value;
  const continueAs = items.find(
    (item) => item.id === lastId && ((item.hasPin && !item.lockedLabel) || (fingerprint && item.hasPasskey)),
  );
  const replacement = (
    <section aria-labelledby="reemplazo" className="space-y-4">
      <div>
        <h2 id="reemplazo" className="text-xl font-semibold">
          Regístrate como reemplazo
        </h2>
        <p className="mt-1 text-muted">
          Con tu RUT y un PIN que elijas. Empiezas a trabajar de inmediato y la administración recibe un aviso para
          aprobarte.
        </p>
      </div>
      <ConciergeForm
        action={registerReplacementAction}
        pinLength={settings.pinLength}
        submitLabel="Registrarme y empezar turno"
        pendingLabel="Registrando…"
        idPrefix="replacement"
      />
    </section>
  );

  return (
    <div className="space-y-6 lg:space-y-4">
      {items.length ? (
        <ShiftStartForm
          // * "Sigo yo" va primero y ya elegido.
          roster={continueAs ? [continueAs, ...items.filter((item) => item !== continueAs)] : items}
          continueAsId={continueAs?.id}
          pinLength={settings.pinLength}
          action={startShiftAction}
          fingerprint={fingerprint}
          replacement={replacement}
        />
      ) : (
        <>
          <EmptyState
            icon={<BadgeIcon />}
            title={t("Aún no hay conserjes en la lista")}
            description="La administración los agrega. Mientras tanto, regístrate como reemplazo."
          />
          <div className="rounded-3xl bg-surface p-4 sm:p-6">{replacement}</div>
        </>
      )}

      {/* * La única salida sin identificarse: una visita no espera (lo registrado queda como "Conserjería"). */}
      <form
        action={skipShiftAction}
        className="flex flex-col items-center border-t border-border pt-4 text-center sm:flex-row sm:justify-center sm:gap-2 lg:pt-2"
      >
        <KeepScreen />
        <button
          type="submit"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 font-semibold text-primary underline-offset-4 hover:underline"
        >
          Seguir sin identificarme
          <ChevronRightIcon className="h-4 w-4" />
        </button>
        <p className="text-sm text-muted">{t("Lo que registres quedará como “Conserjería”, sin tu nombre.")}</p>
      </form>
    </div>
  );
}

function ShiftSkeleton() {
  return (
    <SkeletonPage>
      <Skeleton className="h-6 w-40 rounded-lg" />
      <SkeletonForm />
    </SkeletonPage>
  );
}
