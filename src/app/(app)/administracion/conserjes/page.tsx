import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getConcierges, getConciergeSettings, getEnabledFeatures, getUnidentifiedConciergeActions } from "@/lib/data";
import {
  canManageConcierges,
  CONCIERGE_SETTINGS_PERMISSION,
  morningFirst,
  PIN_LENGTHS,
  SHIFT_COUNTS,
  UNIDENTIFIED_DAYS,
} from "@/lib/concierges";
import { ADMIN_HREF } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getNow, getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { ConciergeCard } from "@/components/concierge/ConciergeCard";
import { ConciergeForm } from "@/components/concierge/ConciergeForm";
import { ConciergeSettingsForm } from "@/components/concierge/ConciergeSettingsForm";
import { Alert } from "@/components/ui/Alert";
import { BackLink } from "@/components/ui/BackLink";
import { EmptyState } from "@/components/ui/EmptyState";
import { BadgeIcon } from "@/components/ui/icons";
import { Skeleton, SkeletonList, SkeletonPage } from "@/components/ui/Skeleton";
import {
  resetConciergePinAction,
  reviewConciergeAction,
  saveConciergeAction,
  setConciergeActiveAction,
  setConciergeSettingsAction,
} from "./actions";
import { conciergeItems } from "./view";

export const metadata: Metadata = {
  title: "Conserjes",
};

/**
 * Conserjes de la caseta: quiénes usan la cuenta compartida de conserjería y se identifican con su PIN. La
 * gestión los carga, aprueba a los reemplazos que se registran en la caseta y restablece su PIN.
 */
export default function ConciergesPage() {
  return (
    <Container className="max-w-4xl space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href={ADMIN_HREF} to="Administración" />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Conserjes de la caseta</h1>
        <p className="mt-1 text-muted">
          Cada conserje se identifica con su nombre y su PIN al empezar el turno: así se sabe quién registró cada
          visita.
        </p>
      </header>
      <Suspense fallback={<ConciergesSkeleton />}>
        <ConciergesContent />
      </Suspense>
    </Container>
  );
}

async function ConciergesContent() {
  const [{ resident }, features, now] = await Promise.all([getSession(), getEnabledFeatures(), getNow()]);
  if (!site.features.conciergeShift || !canManageConcierges(resident.role, features)) notFound();
  const [concierges, settings, unidentified] = await Promise.all([
    getConcierges(),
    getConciergeSettings(),
    features.conciergeShift ? getUnidentifiedConciergeActions(UNIDENTIFIED_DAYS) : 0,
  ]);
  const items = conciergeItems(concierges, now);

  return (
    <div className="space-y-8">
      {!features.conciergeShift && (
        <Alert severity="info">
          El conserje de turno está apagado: la caseta no pide identificarse y todo queda a nombre de Conserjería.
          Puedes cargar a los conserjes antes y encenderlo en Administración, sección Conserjes.
        </Alert>
      )}
      {unidentified > 0 && (
        <Alert severity="warning">
          {unidentified === 1 ? "1 acción" : `${unidentified} acciones`} de la cuenta de conserjería{" "}
          {unidentified === 1 ? "quedó" : "quedaron"} sin identificar en los últimos {UNIDENTIFIED_DAYS} días: alguien
          trabajó sin elegir su nombre en la caseta.
        </Alert>
      )}

      <section aria-labelledby="lista-conserjes" className="space-y-3">
        <h2 id="lista-conserjes" className="text-lg font-semibold">
          Conserjes
        </h2>
        {items.length ? (
          <ul aria-label="Conserjes" className="grid gap-3 sm:grid-cols-2">
            {items.map((item) => (
              <li key={item.id}>
                <ConciergeCard
                  concierge={item}
                  saveAction={saveConciergeAction}
                  reviewAction={reviewConciergeAction}
                  setActiveAction={setConciergeActiveAction}
                  resetPinAction={resetConciergePinAction}
                />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={<BadgeIcon />}
            title="Aún no hay conserjes"
            description="Agrégalos aquí abajo. Un reemplazo que no esté en la lista se puede registrar en la caseta."
          />
        )}
      </section>

      <section aria-labelledby="agregar-conserje" className="space-y-4 rounded-3xl bg-surface p-4 sm:p-6">
        <h2 id="agregar-conserje" className="text-lg font-semibold">
          Agregar conserje
        </h2>
        <p className="text-sm text-muted">
          No necesita correo ni cuenta: usa la de conserjería. Crea su PIN la primera vez que empieza un turno.
        </p>
        <ConciergeForm
          action={saveConciergeAction}
          extra={{ intent: "create" }}
          submitLabel="Agregar conserje"
          idPrefix="new-concierge"
        />
      </section>

      {can(resident.role, CONCIERGE_SETTINGS_PERMISSION) && (
        <section aria-labelledby="configuracion-turno" className="space-y-4">
          <h2 id="configuracion-turno" className="text-lg font-semibold">
            Configuración del turno
          </h2>
          <ConciergeSettingsForm
            pinLength={settings.pinLength}
            pinLengths={PIN_LENGTHS}
            shiftTimes={morningFirst(settings.shiftTimes)}
            shiftCounts={SHIFT_COUNTS}
            action={setConciergeSettingsAction}
          />
        </section>
      )}
    </div>
  );
}

function ConciergesSkeleton() {
  return (
    <SkeletonPage>
      <Skeleton className="h-6 w-40 rounded-lg" />
      <SkeletonList rows={3} />
      <Skeleton className="h-6 w-48 rounded-lg" />
      <SkeletonList rows={2} />
    </SkeletonPage>
  );
}
