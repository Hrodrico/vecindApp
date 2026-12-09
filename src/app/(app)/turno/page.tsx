import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getConciergeRoster, getConciergeSettings, getConciergeShift, getEnabledFeatures } from "@/lib/data";
import { formatMoment, localTime } from "@/lib/datetime";
import { getNow, getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { ConciergeForm } from "@/components/concierge/ConciergeForm";
import { ShiftStartForm } from "@/components/concierge/ShiftStartForm";
import { ActionForm } from "@/components/ui/ActionForm";
import { Alert } from "@/components/ui/Alert";
import { EmptyState } from "@/components/ui/EmptyState";
import { BadgeIcon } from "@/components/ui/icons";
import { Skeleton, SkeletonForm, SkeletonPage } from "@/components/ui/Skeleton";
import { endShiftAction, registerReplacementAction, skipShiftAction, startShiftAction } from "./actions";

export const metadata: Metadata = {
  title: "Turno de conserjería",
};

/**
 * Turno de la caseta: quien empieza su turno elige su nombre y escribe su PIN; lo que registre la cuenta de
 * conserjería queda con su nombre hasta el próximo cambio de turno o hasta "Cambiar de conserje".
 */
export default function ShiftPage() {
  return (
    <Container className="max-w-3xl space-y-6 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Turno de conserjería</h1>
        <p className="mt-1 text-muted">Al empezar tu turno, identifícate: así se sabe quién registró cada visita.</p>
      </header>
      <Suspense fallback={<ShiftSkeleton />}>
        <ShiftContent />
      </Suspense>
    </Container>
  );
}

async function ShiftContent() {
  const [{ resident }, features, now] = await Promise.all([getSession(), getEnabledFeatures(), getNow()]);
  if (resident.role !== "concierge" || !site.features.conciergeShift) notFound();
  if (!features.conciergeShift)
    return (
      <Alert severity="info">
        El conserje de turno está apagado: no necesitas identificarte. Lo enciende la administración.
      </Alert>
    );

  const [shift, roster, settings] = await Promise.all([
    getConciergeShift(),
    getConciergeRoster(),
    getConciergeSettings(),
  ]);

  if (shift)
    return (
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
        <ActionForm action={endShiftAction}>
          <button
            type="submit"
            className="min-h-11 w-full rounded-full border border-border px-6 font-semibold transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:border-accent not-disabled:hover:bg-accent/15 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
          >
            Cambiar de conserje
          </button>
        </ActionForm>
      </section>
    );

  return (
    <div className="space-y-8">
      <section aria-labelledby="identificarse" className="space-y-4">
        <h2 id="identificarse" className="text-lg font-semibold">
          Empezar turno
        </h2>
        {roster.length ? (
          <ShiftStartForm
            roster={roster.map((item) => ({
              id: item.id,
              name: item.name,
              pending: item.pending,
              hasPin: item.hasPin,
              lockedLabel: item.lockedUntil
                ? `PIN bloqueado hasta ${formatMoment(new Date(item.lockedUntil), now, site.locale, site.timeZone)}`
                : undefined,
            }))}
            pinLength={settings.pinLength}
            action={startShiftAction}
          />
        ) : (
          <EmptyState
            icon={<BadgeIcon />}
            title="Aún no hay conserjes en la lista"
            description="La administración los agrega. Mientras tanto, regístrate aquí abajo."
          />
        )}
      </section>

      {/* * Una visita no espera: se puede trabajar sin identificarse (queda como "Conserjería"). */}
      <form action={skipShiftAction} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <button
          type="submit"
          className="min-h-11 w-full rounded-full border border-border px-6 font-semibold transition duration-200 hover:-translate-y-0.5 hover:border-accent hover:bg-accent/15 hover:shadow-lg active:translate-y-0 active:scale-[0.97] active:shadow-none motion-reduce:transform-none sm:w-auto"
        >
          Seguir sin identificarme
        </button>
        <p className="text-sm text-muted">Lo que registres quedará como “Conserjería”, sin tu nombre.</p>
      </form>

      <section aria-labelledby="reemplazo" className="space-y-4 rounded-3xl bg-surface p-4 sm:p-6">
        <h2 id="reemplazo" className="text-lg font-semibold">
          ¿No estás en la lista?
        </h2>
        <p className="text-sm text-muted">
          Si eres reemplazo, regístrate con tu RUT y elige tu PIN. Empiezas a trabajar de inmediato y la administración
          recibe un aviso para aprobarte.
        </p>
        <ConciergeForm
          action={registerReplacementAction}
          pinLength={settings.pinLength}
          submitLabel="Registrarme y empezar turno"
          pendingLabel="Registrando…"
          idPrefix="replacement"
        />
      </section>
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
