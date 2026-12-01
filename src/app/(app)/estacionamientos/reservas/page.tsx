import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getEnabledModules, getParkingReservations, getResidents, getUnits } from "@/lib/data";
import { startOfLocalDay } from "@/lib/datetime";
import { moduleHrefs } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getNow, getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { AllReservationsList } from "@/components/parking/AllReservationsList";
import { ChevronLeftIcon } from "@/components/ui/icons";
import { allReservationsItems } from "../view";

export const metadata: Metadata = {
  title: "Reservas de los vecinos",
};

export default function AllReservationsPage() {
  if (!site.modules.parking) notFound();

  return (
    <Container className="space-y-6 py-6 lg:py-10">
      <header>
        <Link href={moduleHrefs.parking} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-muted">
          <ChevronLeftIcon className="h-4 w-4" />
          {site.labels.parking}
        </Link>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Reservas de los vecinos</h1>
        <p className="mt-1 text-muted">Las de hoy, incluidas las terminadas, y las próximas.</p>
      </header>
      <Suspense fallback={<div aria-hidden className="h-48 rounded-2xl bg-surface" />}>
        <AllReservationsContent />
      </Suspense>
    </Container>
  );
}

async function AllReservationsContent() {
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

  return (
    <AllReservationsList
      items={allReservationsItems(reservations, units, residents, now)}
      emptyText="No hay reservas para hoy ni próximas."
    />
  );
}
