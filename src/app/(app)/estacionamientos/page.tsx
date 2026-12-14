import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getBusySlots, getEnabledFeatures, getParkingReservations, getBoothTerm } from "@/lib/data";
import { formatDuration } from "@/lib/datetime";
import { activeNotices, currentForUnit, reservedLaterToday } from "@/lib/parking";
import { ADMIN_HREF, PARKING_OCCUPANCY_HREF } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { boothText, roleLabel } from "@/lib/booth-terms";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { ReservationForm } from "@/components/parking/ReservationForm";
import { ReservationList } from "@/components/parking/ReservationList";
import { NoticeList } from "@/components/ui/NoticeList";
import { CarIcon, CardIcon, InfoIcon, MoneyIcon, ParkingIcon } from "@/components/ui/icons";
import { PageTools } from "@/components/ui/PageTools";
import { panelIds } from "@/lib/collapsible-panels";
import type { ParkingNoticeIcon } from "@/types/site";
import { cancelReservationAction, reserveParkingAction } from "../actions";
import { reservationListItems } from "./view";
import { Skeleton, SkeletonForm, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { Alert } from "@/components/ui/Alert";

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
          Máximo {formatDuration(rules.maxHours * 60)} por reserva, {rules.maxActivePerUnit} reservas vigentes por
          vivienda y hasta {rules.bookingWindowDays} {rules.bookingWindowDays === 1 ? "día" : "días"} de anticipación.
        </p>
      </header>
      <Suspense fallback={<ParkingSkeleton />}>
        <ParkingContent />
      </Suspense>
    </Container>
  );
}

async function ParkingContent() {
  const [{ resident, unit }, now, modules, term] = await Promise.all([
    getSession(),
    getNow(),
    getVisibleModules(),
    getBoothTerm(),
  ]);
  // * Sin vivienda no se reserva: el personal trabaja en la ocupación (la navegación ya lo lleva ahí).
  if (!unit && can(resident.role, "parking:view-all")) redirect(PARKING_OCCUPANCY_HREF);
  if (!modules.parking) {
    return (
      <Alert severity="info" role="status">
        Las reservas de estacionamientos están desactivadas por la administración.
        {can(resident.role, "modules:manage") && (
          <>
            {" "}
            <Link href={ADMIN_HREF} className="font-semibold text-primary underline">
              Encenderlas en Administración
            </Link>
          </>
        )}
      </Alert>
    );
  }
  /**
   * ! Vista del vecino: no mostrar quién reservó ni cuántas reservas tiene otra vivienda (evita
   * ! conflictos entre vecinos). El formulario solo recibe horarios ocupados; casas y nombres
   * ! quedan en la ocupación, para conserjería y administración.
   */
  const [busy, mine, features] = await Promise.all([
    getBusySlots(now),
    unit ? getParkingReservations({ from: now, unitId: unit.id }) : [],
    getEnabledFeatures(),
  ]);
  const { spots, rules, notices = [] } = site.parking;
  const laterToday = reservedLaterToday(busy, now, site.timeZone);

  return (
    <>
      {/* * Solo el super administrador con vivienda llega aquí y además ve la ocupación (QA). */}
      {can(resident.role, "parking:view-all") && (
        <PageTools
          label="Herramientas de estacionamientos"
          items={[{ href: PARKING_OCCUPANCY_HREF, label: "Ocupación de estacionamientos", icon: <ParkingIcon /> }]}
        />
      )}

      {unit ? (
        <>
          <section aria-labelledby="reservar" className="space-y-3 rounded-3xl bg-surface p-4 sm:p-6">
            <div>
              <h2 id="reservar" className="text-lg font-semibold">
                Reservar
              </h2>
              {laterToday && <p className="text-sm text-muted">{laterToday}</p>}
            </div>
            <NoticeList
              title="Antes de reservar"
              panelId={panelIds.parkingNotices}
              items={activeNotices(notices, features).map(({ id, title, message, icon }) => {
                const Icon = noticeIcons[icon];
                return {
                  id,
                  title,
                  message: boothText(message, term),
                  icon: <Icon className="h-5 w-5" />,
                };
              })}
            />
            <ReservationForm
              // * Al cambiar de vivienda (modo demo) el formulario parte de cero.
              key={unit.id}
              spots={spots}
              rules={rules}
              reservations={busy}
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
                {/* * La ocupación de un servicio no cuenta para el límite. */}(
                {currentForUnit(mine, unit.id, now).length} de {rules.maxActivePerUnit})
              </span>
            </h2>
            <ReservationList
              items={reservationListItems(mine, now)}
              cancelAction={cancelReservationAction}
              emptyText="Tu vivienda no tiene reservas vigentes."
              emptyHint="Cuando reserves un estacionamiento de visitas, aparecerá aquí."
            />
          </section>
        </>
      ) : (
        // * Las reservas son por vivienda: quien no vive en el condominio solo ve el estado.
        <Alert severity="info" role="status">
          Las reservas son por vivienda y tu perfil de {roleLabel(resident.role, term)} no tiene una asignada.
        </Alert>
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
    <SkeletonPage>
      <SkeletonSection card>
        <Skeleton tone="background" className="h-20 rounded-2xl" />
        <SkeletonForm fields={3} />
      </SkeletonSection>
      <SkeletonSection>
        <SkeletonList rows={2} />
      </SkeletonSection>
    </SkeletonPage>
  );
}
