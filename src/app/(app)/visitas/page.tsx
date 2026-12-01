import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getEnabledModules, getUnits, getVisitorEntries } from "@/lib/data";
import { startOfLocalDay } from "@/lib/datetime";
import { ADMIN_HREF } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getNow, getSession } from "@/lib/session";
import { visitorKindLabels, visitorKinds, visitorParkingLabels, visitorParkingOptions } from "@/lib/visitors";
import { Container } from "@/components/layout/Container";
import { VisitorEntryForm } from "@/components/visitors/VisitorEntryForm";
import { VisitorEntryList } from "@/components/visitors/VisitorEntryList";
import { registerVisitorAction, registerVisitorExitAction } from "../actions";
import { visitorEntryItems } from "./view";

export const metadata: Metadata = {
  title: site.labels.visitors,
};

const DAY = 24 * 60 * 60_000;
/** El vecino ve las visitas de su vivienda de los últimos días (el registro completo dura 12 meses). */
const RESIDENT_HISTORY_DAYS = 30;

export default function VisitorsPage() {
  if (!site.modules.visitors) notFound();

  return (
    <Container className="space-y-8 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{site.labels.visitors}</h1>
        <p className="mt-1 text-muted">Quién entra al condominio, a qué vivienda va y dónde deja el vehículo.</p>
      </header>
      <Suspense fallback={<div aria-hidden className="h-64 rounded-3xl bg-surface" />}>
        <VisitorsContent />
      </Suspense>
    </Container>
  );
}

async function VisitorsContent() {
  const [{ resident, unit }, now, modules] = await Promise.all([getSession(), getNow(), getEnabledModules()]);
  if (!modules.visitors) {
    return (
      <p role="status" className="rounded-2xl border border-border bg-surface p-4">
        El registro de visitas está desactivado por la administración.
        {can(resident.role, "modules:manage") && (
          <>
            {" "}
            <Link href={ADMIN_HREF} className="font-semibold text-primary underline">
              Encenderlo en Administración
            </Link>
          </>
        )}
      </p>
    );
  }

  if (can(resident.role, "visitors:manage")) return <StaffView now={now} />;
  if (!unit) notFound();

  // * Vista del vecino: solo las visitas de su vivienda (en la base lo asegura RLS) y sin el RUT.
  const [entries, units] = await Promise.all([
    getVisitorEntries({ unitId: unit.id, from: new Date(now.getTime() - RESIDENT_HISTORY_DAYS * DAY) }),
    getUnits(),
  ]);
  return (
    <section aria-labelledby="visitas-vivienda" className="space-y-3">
      <h2 id="visitas-vivienda" className="text-lg font-semibold">
        Visitas a {unit.label}
      </h2>
      <p className="text-sm text-muted">Las registradas por conserjería en los últimos {RESIDENT_HISTORY_DAYS} días.</p>
      <VisitorEntryList
        items={visitorEntryItems(entries, units, now, { withRut: false })}
        emptyText="Conserjería no ha registrado visitas a tu vivienda en estos días."
      />
    </section>
  );
}

async function StaffView({ now }: { now: Date }) {
  const [inside, today, units] = await Promise.all([
    getVisitorEntries({ open: true }),
    getVisitorEntries({ from: startOfLocalDay(now, site.timeZone) }),
    getUnits(),
  ]);
  const left = today.filter((entry) => entry.exitedAt);

  return (
    <>
      <section aria-labelledby="registrar-ingreso" className="space-y-3 rounded-3xl bg-surface p-4 sm:p-6">
        <h2 id="registrar-ingreso" className="text-lg font-semibold">
          Registrar ingreso
        </h2>
        <VisitorEntryForm
          units={units.map(({ id, label }) => ({ value: id, label }))}
          kinds={visitorKinds.map((kind) => ({ value: kind, label: visitorKindLabels[kind] }))}
          parkingOptions={visitorParkingOptions.map((option) => ({ value: option, label: visitorParkingLabels[option] }))}
          spots={site.parking.spots.map(({ id, label }) => ({ value: id, label }))}
          action={registerVisitorAction}
        />
      </section>

      <section aria-labelledby="dentro" className="space-y-3">
        <h2 id="dentro" className="text-lg font-semibold">
          Dentro del condominio <span className="font-normal text-muted">({inside.length})</span>
        </h2>
        <VisitorEntryList
          items={visitorEntryItems(inside, units, now, { withRut: true })}
          emptyText="No hay visitas dentro del condominio."
          exitAction={registerVisitorExitAction}
        />
      </section>

      <section aria-labelledby="salidas-hoy" className="space-y-3">
        <h2 id="salidas-hoy" className="text-lg font-semibold">
          Salidas de hoy
        </h2>
        <VisitorEntryList items={visitorEntryItems(left, units, now, { withRut: true })} emptyText="Nadie ha salido hoy." />
      </section>
    </>
  );
}
