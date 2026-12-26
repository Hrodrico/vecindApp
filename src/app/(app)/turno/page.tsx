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
import { ShiftStartForm, type FingerprintOption, type RosterItem } from "@/components/concierge/ShiftStartForm";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Alert } from "@/components/ui/Alert";
import { EmptyState } from "@/components/ui/EmptyState";
import { BadgeIcon, ChevronDownIcon, ChevronRightIcon } from "@/components/ui/icons";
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
    <Container width="xl" className="space-y-6 py-6 lg:py-12">
      <header className="text-center">
        <span
          aria-hidden
          className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-primary/12 text-primary"
        >
          <BadgeIcon className="h-7 w-7" />
        </span>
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
    ? { start: startPasskeyAction, poll: pollPasskeyAction, pollMs: PASSKEY_POLL_MS, showLink: demoMode }
    : undefined;
  // * "Sigo yo": quien trabajaba aquí y su turno se cerró por la hora (el relevo se atrasa) sigue con su PIN o su huella.
  const lastId = jar.get(CONCIERGE_LAST_COOKIE)?.value;
  const continueAs = items.find(
    (item) => item.id === lastId && ((item.hasPin && !item.lockedLabel) || (fingerprint && item.hasPasskey)),
  );
  const others = continueAs ? items.filter((item) => item !== continueAs) : items;

  return (
    <div className="space-y-6">
      {continueAs && (
        <section aria-labelledby="sigo-yo" className="space-y-4 rounded-3xl bg-surface p-4 sm:p-6">
          <div>
            <h2 id="sigo-yo" className="text-lg font-semibold">
              {continueAs.name}, ¿sigues hasta que llegue el relevo?
            </h2>
            <p className="mt-1 text-sm text-muted">
              {t(
                fingerprint && continueAs.hasPasskey
                  ? "Tu turno se cerró a la hora del cambio. Pon tu huella (o tu PIN) y sigue; cuando llegue el relevo, toca “Terminar mi turno” en tu menú, arriba."
                  : "Tu turno se cerró a la hora del cambio. Escribe tu PIN y sigue; cuando llegue el relevo, toca “Terminar mi turno” en tu menú, arriba.",
              )}
            </p>
          </div>
          <ShiftStartForm
            roster={[]}
            continueAs={continueAs}
            pinLength={settings.pinLength}
            action={startShiftAction}
            fingerprint={fingerprint}
          />
        </section>
      )}

      <section aria-labelledby="identificarse" className="space-y-4">
        {/* * Sin "Sigo yo", el título repetiría el "¿Quién eres?" del formulario: queda solo para el lector de pantalla. */}
        <h2 id="identificarse" className={continueAs ? "text-lg font-semibold" : "sr-only"}>
          {continueAs ? "¿Llegó el relevo?" : "¿Quién empieza el turno?"}
        </h2>
        {others.length ? (
          <ShiftStartForm
            roster={others}
            pinLength={settings.pinLength}
            action={startShiftAction}
            fingerprint={fingerprint}
          />
        ) : (
          <EmptyState
            icon={<BadgeIcon />}
            title={t("Aún no hay conserjes en la lista")}
            description="La administración los agrega. Mientras tanto, regístrate como reemplazo."
          />
        )}
      </section>

      {/* * El reemplazo es la excepción: plegado, para que la lista y el PIN sean lo primero que se ve. */}
      <section aria-labelledby="reemplazo" className="rounded-3xl bg-surface">
        <details className="group">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 sm:px-6 [&::-webkit-details-marker]:hidden">
            <span>
              <span id="reemplazo" className="block font-semibold">
                ¿No estás en la lista?
              </span>
              <span className="block text-sm text-muted">Regístrate como reemplazo.</span>
            </span>
            <ChevronDownIcon className="h-5 w-5 shrink-0 transition group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <div className="space-y-4 px-4 pb-4 sm:px-6 sm:pb-6">
            <p className="text-sm text-muted">
              Regístrate con tu RUT y elige tu PIN. Empiezas a trabajar de inmediato y la administración recibe un aviso
              para aprobarte.
            </p>
            <ConciergeForm
              action={registerReplacementAction}
              pinLength={settings.pinLength}
              submitLabel="Registrarme y empezar turno"
              pendingLabel="Registrando…"
              idPrefix="replacement"
            />
          </div>
        </details>
      </section>

      {/* * La única salida sin identificarse: una visita no espera (lo registrado queda como "Conserjería"). */}
      <form action={skipShiftAction} className="border-t border-border pt-6 text-center">
        <KeepScreen />
        <button
          type="submit"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 font-semibold text-primary underline-offset-4 hover:underline"
        >
          Seguir sin identificarme
          <ChevronRightIcon className="h-4 w-4" />
        </button>
        <p className="mt-1 text-sm text-muted">{t("Lo que registres quedará como “Conserjería”, sin tu nombre.")}</p>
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
