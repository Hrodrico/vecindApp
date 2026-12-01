import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getEnabledModules, getParkingReservations, getUnits } from "@/lib/data";
import { formatDuration } from "@/lib/datetime";
import { ADMIN_HREF, PARKING_OCCUPANCY_HREF } from "@/lib/navigation";
import { can, roleLabels } from "@/lib/roles";
import { getNow, getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { ReservationForm } from "@/components/parking/ReservationForm";
import { ReservationList } from "@/components/parking/ReservationList";
import { SpotGrid } from "@/components/parking/SpotGrid";
import { NoticeList } from "@/components/ui/NoticeList";
import { CarIcon, CardIcon, InfoIcon, MoneyIcon } from "@/components/ui/icons";
import type { ParkingNoticeIcon } from "@/types/site";
import { cancelReservationAction, reserveParkingAction } from "../actions";
import { reservationListItems, spotGridItems } from "./view";

export const metadata: Metadata = {
  title: site.labels.parking,
};

export default function ParkingPage() {
  if (!site.modules.parking) notFound();
  const { rules } = site.parking;

  return (
    <Container className="space-y-8 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{site.labels.parking}</h1>
        <p className="mt-1 text-muted">
          Para visitas. Máximo {formatDuration(rules.maxHours * 60)} por reserva, {rules.maxActivePerUnit} reservas
          vigentes por vivienda y hasta {rules.bookingWindowDays} {rules.bookingWindowDays === 1 ? "día" : "días"} de
          anticipación.
        </p>
      </header>
      <Suspense fallback={<ParkingSkeleton />}>
        <ParkingContent />
      </Suspense>
    </Container>
  );
}

async function ParkingContent() {
  const [{ resident, unit }, now, modules] = await Promise.all([getSession(), getNow(), getEnabledModules()]);
  // * Sin vivienda no se reserva: el personal trabaja en la ocupación (la navegación ya lo lleva ahí).
  if (!unit && can(resident.role, "parking:view-all")) redirect(PARKING_OCCUPANCY_HREF);
  if (!modules.parking) {
    return (
      <p role="status" className="rounded-2xl border border-border bg-surface p-4">
        Las reservas de estacionamientos están desactivadas por la administración.
        {can(resident.role, "modules:manage") && (
          <>
            {" "}
            <Link href={ADMIN_HREF} className="font-semibold text-primary underline">
              Encenderlas en Administración
            </Link>
          </>
        )}
      </p>
    );
  }
  const [reservations, units] = await Promise.all([getParkingReservations({ from: now }), getUnits()]);
  const { spots, rules, notices = [] } = site.parking;
  const mine = (unitId: string) => reservations.filter((r) => r.unitId === unitId);

  return (
    <>
      {/* * Solo el super administrador con vivienda llega aquí y además ve la ocupación (QA). */}
      {can(resident.role, "parking:view-all") && (
        <Link
          href={PARKING_OCCUPANCY_HREF}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 text-sm font-semibold transition hover:bg-surface active:scale-95 motion-reduce:active:scale-100"
        >
          Ir a Ocupación de estacionamientos
        </Link>
      )}

      <section aria-labelledby="ahora" className="space-y-3">
        <h2 id="ahora" className="text-lg font-semibold">
          Ahora
        </h2>
        <SpotGrid items={spotGridItems(reservations, units, now)} />
      </section>

      {unit ? (
        <>
          <section aria-labelledby="reservar" className="space-y-3 rounded-3xl bg-surface p-4 sm:p-6">
            <h2 id="reservar" className="text-lg font-semibold">
              Reservar
            </h2>
            <NoticeList
              title="Antes de reservar"
              items={notices
                .filter((notice) => notice.enabled)
                .map(({ id, title, message, icon }) => {
                  const Icon = noticeIcons[icon];
                  return {
                    id,
                    title,
                    message,
                    icon: <Icon className="h-5 w-5" />,
                  };
                })}
            />
            <ReservationForm
              // * Al cambiar de vivienda (modo demo) el formulario parte de cero.
              key={unit.id}
              spots={spots}
              rules={rules}
              reservations={reservations.map(({ spotId, startsAt, endsAt }) => ({
                spotId,
                startsAt,
                endsAt,
              }))}
              now={now.toISOString()}
              locale={site.locale}
              timeZone={site.timeZone}
              action={reserveParkingAction}
            />
          </section>

          <section aria-labelledby="mis-reservas" className="space-y-3">
            <h2 id="mis-reservas" className="text-lg font-semibold">
              Reservas de {unit.label}{" "}
              <span className="font-normal text-muted">
                ({mine(unit.id).length} de {rules.maxActivePerUnit})
              </span>
            </h2>
            <ReservationList
              items={reservationListItems(mine(unit.id), now)}
              cancelAction={cancelReservationAction}
              emptyText="Tu vivienda no tiene reservas vigentes."
            />
          </section>
        </>
      ) : (
        // * Las reservas son por vivienda: quien no vive en el condominio solo ve el estado.
        <p role="status" className="rounded-2xl border border-border bg-surface p-4 text-sm">
          Las reservas son por vivienda y tu perfil de {roleLabels[resident.role]} no tiene una asignada.
        </p>
      )}
    </>
  );
}

const noticeIcons: Record<ParkingNoticeIcon, typeof CarIcon> = {
  visitors: CarIcon,
  fine: MoneyIcon,
  card: CardIcon,
  info: InfoIcon,
};

function ParkingSkeleton() {
  return (
    <div aria-hidden className="space-y-3">
      <div className="h-6 w-24 rounded bg-surface" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {site.parking.spots.map((spot) => (
          <div key={spot.id} className="h-[4.5rem] rounded-2xl bg-surface" />
        ))}
      </div>
    </div>
  );
}
