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
import { formatMoment, localTime } from "@/lib/datetime";
import { getNow, getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { ConciergeForm } from "@/components/concierge/ConciergeForm";
import { ShiftStartForm, type RosterItem } from "@/components/concierge/ShiftStartForm";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { ActionForm } from "@/components/ui/ActionForm";
import { Alert } from "@/components/ui/Alert";
import { EmptyState } from "@/components/ui/EmptyState";
import { BadgeIcon, ChevronDownIcon, ChevronRightIcon } from "@/components/ui/icons";
import { Skeleton, SkeletonForm, SkeletonPage } from "@/components/ui/Skeleton";
import { BoothText } from "../booth-text";
import { endShiftAction, registerReplacementAction, skipShiftAction, startShiftAction } from "./actions";

// * Título neutro: la página es estática y el nombre (conserje o guardia) se lee por petición.
export const metadata: Metadata = {
  title: "Turno de la caseta",
};

/**
 * Turno de la caseta: quien empieza su turno elige su nombre y escribe su PIN; lo que registre la cuenta de
 * conserjería queda con su nombre hasta el próximo cambio de turno o hasta "Cambiar de conserje". Es una pantalla
 * enfocada, sin menú (ver FOCUS_PATHS en el layout), como el ingreso de una caja: una sola tarea y una salida clara.
 */
export default function ShiftPage() {
  return (
    <Container className="max-w-xl space-y-6 py-6 lg:py-12">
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
      <Suspense fallback={<ShiftSkeleton />}>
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

  if (shift)
    return (
      <div className="space-y-4">
        <section aria-labelledby="de-turno" className="space-y-4 rounded-3xl bg-surface p-4 sm:p-6">
          <h2 id="de-turno" className="text-lg font-semibold">
            De turno
          </h2>
          <div className="flex items-center gap-3">
            <BadgeIcon className="h-8 w-8 shrink-0 text-primary" />
            <div>
              <p className="text-xl font-bold">{shift.name}</p>
              <p className="text-sm text-muted">
                Hasta las {localTime(new Date(shift.endsAt), site.timeZone)}, el próximo cambio de turno.
              </p>
            </div>
          </div>
          {shift.pending && (
            <Alert severity="info">
              Te registraste como reemplazo: la administración debe aprobarte. Mientras tanto, trabajas igual.
            </Alert>
          )}
          {/**
           * * Las dos salidas de la pantalla, juntas y como botones: seguir trabajando (lo habitual, el principal) o
           * * dejar el equipo a otro conserje. En celular, una bajo la otra y a todo el ancho.
           */}
          <div className="flex flex-col gap-3 sm:flex-row-reverse sm:justify-end">
            <ButtonLink href="/" className="min-h-11 py-0">
              Ir al inicio
              <ChevronRightIcon className="h-4 w-4" />
            </ButtonLink>
            <ActionForm action={endShiftAction}>
              <button
                type="submit"
                className="min-h-11 w-full rounded-full border border-border px-6 text-sm font-semibold transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:border-accent not-disabled:hover:bg-accent/15 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
              >
                {t("Cambiar de conserje")}
              </button>
            </ActionForm>
          </div>
        </section>
      </div>
    );

  const items: RosterItem[] = roster.map((item) => ({
    id: item.id,
    name: item.name,
    pending: item.pending,
    hasPin: item.hasPin,
    lockedLabel: item.lockedUntil
      ? `PIN bloqueado hasta ${formatMoment(new Date(item.lockedUntil), now, site.locale, site.timeZone)}`
      : undefined,
  }));
  // * "Sigo yo": quien trabajaba aquí y su turno se cerró por la hora (el relevo se atrasa) sigue con su PIN.
  const lastId = jar.get(CONCIERGE_LAST_COOKIE)?.value;
  const continueAs = items.find((item) => item.id === lastId && item.hasPin && !item.lockedLabel);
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
                "Tu turno se cerró a la hora del cambio. Escribe tu PIN y sigue; cuando llegue el relevo, toca “Cambiar de conserje”.",
              )}
            </p>
          </div>
          <ShiftStartForm
            roster={[]}
            continueAs={continueAs}
            pinLength={settings.pinLength}
            action={startShiftAction}
          />
        </section>
      )}

      <section aria-labelledby="identificarse" className="space-y-4">
        {/* * Sin "Sigo yo", el título repetiría el "¿Quién eres?" del formulario: queda solo para el lector de pantalla. */}
        <h2 id="identificarse" className={continueAs ? "text-lg font-semibold" : "sr-only"}>
          {continueAs ? "¿Llegó el relevo?" : "¿Quién empieza el turno?"}
        </h2>
        {others.length ? (
          <ShiftStartForm roster={others} pinLength={settings.pinLength} action={startShiftAction} />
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
