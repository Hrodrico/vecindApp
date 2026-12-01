import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getEnabledModules, getParkingReservations, getResidents, getUnits } from "@/lib/data";
import { startOfLocalDay } from "@/lib/datetime";
import { can } from "@/lib/roles";
import { getNow, getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { AllReservationsList } from "@/components/parking/AllReservationsList";
import { SpotGrid } from "@/components/parking/SpotGrid";
import { staffReservationAction } from "../../actions";
import { allReservationsItems, spotGridItems } from "../view";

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
      <Suspense fallback={<div aria-hidden className="h-64 rounded-2xl bg-surface" />}>
        <OccupancyContent />
      </Suspense>
    </Container>
  );
}

async function OccupancyContent() {
  const [{ resident }, now, modules] = await Promise.all([getSession(), getNow(), getEnabledModules()]);
  // * Muestra nombres y viviendas de todos: solo conserjería, administración y super administrador.
  if (!can(resident.role, "parking:view-all")) notFound();
  if (!modules.parking) {
    return (
      <p role="status" className="rounded-2xl border border-border bg-surface p-4">
        Las reservas de estacionamientos están desactivadas por la administración.
      </p>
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
          action={can(resident.role, "parking:cancel-any") ? staffReservationAction : undefined}
        />
      </section>
    </>
  );
}
