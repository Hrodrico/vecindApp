import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getParkingReservations, getResidents, getUnits } from "@/lib/data";
import { startOfLocalDay } from "@/lib/datetime";
import { can } from "@/lib/roles";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { AllReservationsList } from "@/components/parking/AllReservationsList";
import { SpotGrid } from "@/components/parking/SpotGrid";
import { staffReservationAction } from "../../actions";
import { allReservationsItems, spotGridItems } from "../view";
import { Skeleton, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { Alert } from "@/components/ui/Alert";

export const metadata: Metadata = {
  title: "Ocupación de estacionamientos",
};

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
  if (!can(resident.role, "parking:view-all")) notFound();
  if (!modules.parking) {
    return (
      <Alert severity="info" role="status">
        Las reservas de estacionamientos están desactivadas por la administración.
      </Alert>
    );
  }

  const [reservations, units, residents] = await Promise.all([
    getParkingReservations({ from: startOfLocalDay(now, site.timeZone) }),
    getUnits(),
    getResidents(),
  ]);
  const current = reservations.filter((r) => new Date(r.endsAt) > now);

  return (
    <>
      <section aria-labelledby="ahora" className="space-y-3">
        <h2 id="ahora" className="text-lg font-semibold">
          Ahora
        </h2>
        <SpotGrid items={spotGridItems(current, units, now, residents)} />
      </section>

      <section aria-labelledby="reservas-del-dia" className="space-y-3">
        <h2 id="reservas-del-dia" className="text-lg font-semibold">
          Reservas de hoy y próximas
        </h2>
        <AllReservationsList
          items={allReservationsItems(reservations, units, residents, now)}
          emptyText="No hay reservas para hoy ni próximas."
          emptyHint="Las reservas de los vecinos y las visitas que estacionan aparecerán aquí."
          action={can(resident.role, "parking:cancel-any") ? staffReservationAction : undefined}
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
