import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import {
  getBusySlots,
  getEnabledFeatures,
  getParkingReservations,
  getResidents,
  getUnits,
  getWorkPermits,
} from "@/lib/data";
import { localDate, startOfLocalDay } from "@/lib/datetime";
import { parkingChanges, SPOT_SOON_MINUTES } from "@/lib/parking";
import { can } from "@/lib/roles";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { MAX_PERMIT_REASON, MAX_PERMITS, PERMIT_PAUSE_DAYS, permitStartDays } from "@/lib/work-permits";
import { Container } from "@/components/layout/Container";
import { AllReservationsList } from "@/components/parking/AllReservationsList";
import { SpotGrid } from "@/components/parking/SpotGrid";
import { WorkPermitCard } from "@/components/parking/WorkPermitCard";
import { WorkPermitForm } from "@/components/parking/WorkPermitForm";
import { AddDisclosure } from "@/components/ui/AddDisclosure";
import { RefreshAt } from "@/components/ui/RefreshAt";
import { RefreshOnReturn } from "@/components/ui/RefreshOnReturn";
import { staffReservationAction } from "../../actions";
import { cancelWorkPermitAction, createWorkPermitAction, extendWorkPermitAction } from "../actions";
import { activePermits, allReservationsItems, spotGridItems, workPermitItem } from "../view";
import { Skeleton, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { Alert } from "@/components/ui/Alert";

export const metadata: Metadata = {
  title: "Ocupación de estacionamientos",
};

/** La caseta la deja abierta: además de los cambios de hora, lee cada tanto las reservas que hacen los vecinos. */
const OCCUPANCY_REFRESH_MS = 5 * 60_000;

/** Para conserjería y administración: quién ocupa cada estacionamiento y las reservas del día. */
export default function ParkingOccupancyPage() {
  if (!site.modules.parking) notFound();

  return (
    <Container className="space-y-8 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Ocupación de estacionamientos</h1>
        <p className="mt-1 text-muted">Quién ocupa cada estacionamiento y las reservas de hoy y las próximas.</p>
      </header>
      <Suspense fallback={<OccupancySkeleton />}>
        <OccupancyContent />
      </Suspense>
    </Container>
  );
}

async function OccupancyContent() {
  const [{ resident }, now, modules] = await Promise.all([getSession(), getNow(), getVisibleModules()]);
  // * Muestra nombres y viviendas de todos: solo conserjería, administración y super administrador.
  if (!can(resident, "parking:view-all")) notFound();
  if (!modules.parking) {
    return (
      <Alert severity="info" role="status">
        Las reservas de estacionamientos están desactivadas por la administración.
      </Alert>
    );
  }

  const [reservations, units, residents, allPermits, features, busy] = await Promise.all([
    getParkingReservations({ from: startOfLocalDay(now, site.timeZone) }),
    getUnits(),
    getResidents(),
    getWorkPermits(),
    getEnabledFeatures(),
    getBusySlots(now),
  ]);
  const permits = activePermits(allPermits, now);
  const managesPermits = can(resident, "parking:work-permits");
  const grantsPermits = managesPermits && features.parkingWorkPermit;
  const current = reservations.filter((r) => new Date(r.endsAt) > now);

  return (
    <>
      {/* * Sin esto, a las 18:02 seguía en amarillo "Próxima: 18:00" una reserva que ya había empezado. */}
      <RefreshAt at={parkingChanges(current, now, SPOT_SOON_MINUTES)} everyMs={OCCUPANCY_REFRESH_MS} />
      <RefreshOnReturn />
      <section aria-labelledby="ahora" className="space-y-3">
        <h2 id="ahora" className="text-lg font-semibold">
          Ahora
        </h2>
        <SpotGrid items={spotGridItems(current, units, now, residents, permits)} />
      </section>

      {(permits.length > 0 || grantsPermits) && (
        <section aria-labelledby="permisos-obra" className="space-y-3">
          <h2 id="permisos-obra" className="text-lg font-semibold">
            Permisos por obra {permits.length > 0 && <span className="font-normal text-muted">({permits.length})</span>}
          </h2>
          <p className="max-w-prose text-sm text-muted">
            Autos de residentes con una obra en su casa. No se registran como visitas ni se les pide tarjeta.
          </p>
          {permits.length > 0 && (
            <div className="grid items-start gap-3 lg:grid-cols-2">
              {permits.map((permit) => (
                <WorkPermitCard
                  key={permit.id}
                  item={workPermitItem(permit, now, units)}
                  extendAction={managesPermits ? extendWorkPermitAction : undefined}
                  cancelAction={managesPermits ? cancelWorkPermitAction : undefined}
                  pauseDays={PERMIT_PAUSE_DAYS}
                  maxReasonLength={MAX_PERMIT_REASON}
                />
              ))}
            </div>
          )}
          {grantsPermits && (
            <AddDisclosure id="dar-permiso" label="Dar un permiso por obra">
              <p className="max-w-prose text-sm text-muted">
                Cada vivienda registra el suyo. Desde aquí puedes dar otro aunque no hayan pasado los{" "}
                {PERMIT_PAUSE_DAYS} días o ya haya {MAX_PERMITS} en el condominio.
              </p>
              <WorkPermitForm
                action={createWorkPermitAction}
                unit={{ options: units.map((unit) => ({ value: unit.id, label: unit.label })) }}
                spots={site.parking.spots}
                busy={busy}
                startDays={permitStartDays(localDate(now, site.timeZone))}
                now={now.toISOString()}
                locale={site.locale}
                timeZone={site.timeZone}
                submitLabel="Dar permiso"
              />
            </AddDisclosure>
          )}
        </section>
      )}

      <section aria-labelledby="reservas-del-dia" className="space-y-3">
        <h2 id="reservas-del-dia" className="text-lg font-semibold">
          Reservas de hoy y próximas
        </h2>
        <AllReservationsList
          items={allReservationsItems(reservations, units, residents, now)}
          emptyText="No hay reservas para hoy ni próximas."
          emptyHint="Las reservas de los vecinos y las visitas que estacionan aparecerán aquí."
          action={can(resident, "parking:cancel-any") ? staffReservationAction : undefined}
        />
      </section>
    </>
  );
}

function OccupancySkeleton() {
  return (
    <SkeletonPage>
      <SkeletonSection>
        <Skeleton className="h-4 w-36" />
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6">
          {Array.from({ length: 12 }, (_, i) => (
            <Skeleton key={i} className="h-30 rounded-2xl sm:h-34" />
          ))}
        </div>
      </SkeletonSection>
      <SkeletonSection>
        <SkeletonList rows={3} />
      </SkeletonSection>
    </SkeletonPage>
  );
}
