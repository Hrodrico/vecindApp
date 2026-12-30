import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ModuleOff } from "@/app/(app)/ModuleOff";
import { site } from "@/lib/site";
import {
  getAdministrationContactEmail,
  getBusySlots,
  getEnabledFeatures,
  getParkingReservations,
  getParkingRules,
  getBoothTerm,
  getVehicles,
  getWorkPermits,
} from "@/lib/data";
import { dayLabel, formatDuration, localDate } from "@/lib/datetime";
import { activeNotices, currentForUnit, parkingChanges, remainingForUnit, reservedLaterToday } from "@/lib/parking";
import { ADMIN_HREF, PARKING_OCCUPANCY_HREF } from "@/lib/navigation";
import { formatPlate } from "@/lib/plate";
import { isUnitHolder } from "@/lib/residents";
import { can } from "@/lib/roles";
import { boothText, roleLabel } from "@/lib/booth-terms";
import { getNow, getSession, getVisibleModules, type Session } from "@/lib/session";
import { MAX_PERMIT_REASON, PERMIT_PAUSE_DAYS, permitPauseEnd, permitStartDays } from "@/lib/work-permits";
import { Container } from "@/components/layout/Container";
import { ReservationForm } from "@/components/parking/ReservationForm";
import { ReservationList } from "@/components/parking/ReservationList";
import { WorkPermitCard } from "@/components/parking/WorkPermitCard";
import { WorkPermitForm } from "@/components/parking/WorkPermitForm";
import { WorkRulesNotice } from "@/components/parking/WorkRulesNotice";
import { AddDisclosure } from "@/components/ui/AddDisclosure";
import { NoticeList } from "@/components/ui/NoticeList";
import { CarIcon, CardIcon, InfoIcon, MoneyIcon, ParkingIcon, WrenchIcon } from "@/components/ui/icons";
import { PageTools } from "@/components/ui/PageTools";
import { panelIds } from "@/lib/collapsible-panels";
import type { BusySlot, ParkingReservation } from "@/types/content";
import type { ParkingNoticeIcon } from "@/types/site";
import { cancelReservationAction, reserveParkingAction } from "../actions";
import { createWorkPermitAction, endWorkPermitAction } from "./actions";
import { activePermits, ownPermitSpots, reservationListItems, unitLimitMessage, workPermitItem } from "./view";
import { Skeleton, SkeletonForm, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { Alert } from "@/components/ui/Alert";
import { RefreshAt } from "@/components/ui/RefreshAt";

export const metadata: Metadata = {
  title: site.labels.parking,
};

export default function ParkingPage() {
  if (!site.modules.parking) notFound();

  return (
    <Container className="space-y-8 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{site.labels.parking}</h1>
        {/* * Las reglas vienen de la base: el título sale de inmediato y el resumen llega con los datos. */}
        <Suspense fallback={<Skeleton className="mt-2 h-5 w-full max-w-xl rounded" />}>
          <RulesSummary />
        </Suspense>
      </header>
      <Suspense fallback={<ParkingSkeleton />}>
        <ParkingContent />
      </Suspense>
    </Container>
  );
}

async function RulesSummary() {
  const rules = await getParkingRules();
  return (
    <p className="mt-1 text-muted">
      Máximo {formatDuration(rules.maxHours * 60)} por reserva, {rules.maxActivePerUnit} reservas vigentes por vivienda
      y hasta {rules.bookingWindowDays} {rules.bookingWindowDays === 1 ? "día" : "días"} de anticipación.
    </p>
  );
}

async function ParkingContent() {
  const [session, now, modules, term] = await Promise.all([
    getSession(),
    getNow(),
    getVisibleModules(),
    getBoothTerm(),
  ]);
  const { resident, unit } = session;
  // * Sin vivienda no se reserva: el personal trabaja en la ocupación (la navegación ya lo lleva ahí).
  if (!unit && can(resident, "parking:view-all")) redirect(PARKING_OCCUPANCY_HREF);
  if (!modules.parking) {
    return (
      <ModuleOff resident={resident}>
        Las reservas de estacionamientos están desactivadas por la administración.
        {can(resident, "modules:manage") && (
          <>
            {" "}
            <Link href={ADMIN_HREF} className="font-semibold text-primary underline">
              Encenderlas en Administración
            </Link>
          </>
        )}
      </ModuleOff>
    );
  }
  /**
   * ! Vista del vecino: no mostrar quién reservó ni cuántas reservas tiene otra vivienda (evita
   * ! conflictos entre vecinos). El formulario solo recibe horarios ocupados; casas y nombres
   * ! quedan en la ocupación, para conserjería y administración.
   */
  const [busy, mine, features, rules] = await Promise.all([
    getBusySlots(now),
    unit ? getParkingReservations({ from: now, unitId: unit.id }) : [],
    getEnabledFeatures(),
    getParkingRules(),
  ]);
  const { spots, notices = [] } = site.parking;
  const withPermit = mine.some((reservation) => reservation.permitId);
  const laterToday = reservedLaterToday(busy, now, site.timeZone);

  return (
    <>
      {/* * "Hoy: 2 reservados…", los horarios del formulario y "En curso" de cada reserva cambian con la hora. */}
      <RefreshAt at={parkingChanges([...busy, ...mine], now)} />
      {/* * Solo el super administrador con vivienda llega aquí y además ve la ocupación (QA). */}
      {can(resident, "parking:view-all") && (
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
              remaining={remainingForUnit(mine, unit.id, rules, now)}
              now={now.toISOString()}
              locale={site.locale}
              timeZone={site.timeZone}
              action={reserveParkingAction}
            />
          </section>

          <WorkPermitSection session={session} busy={busy} mine={mine} now={now} enabled={features.parkingWorkPermit} />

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
              emptyText={withPermit ? "Solo tienes el permiso por obra." : "Tu vivienda no tiene reservas vigentes."}
              emptyHint={
                withPermit
                  ? "Cuenta como una de tus reservas. Las de tus visitas aparecerán aquí."
                  : "Cuando reserves un estacionamiento de visitas, aparecerá aquí."
              }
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

/**
 * Permiso por obra de la vivienda: el vigente (lo ve toda la casa) o, para un titular, el formulario plegado. Si hoy
 * no puede registrar uno, dice por qué en vez de mostrarlo.
 */
async function WorkPermitSection({
  session: { resident, unit },
  busy,
  mine,
  now,
  enabled,
}: {
  session: Session;
  busy: BusySlot[];
  mine: ParkingReservation[];
  now: Date;
  enabled: boolean;
}) {
  if (!unit) return null;
  const holder = isUnitHolder(resident.relation);
  const permits = await getWorkPermits({ unitId: unit.id });
  const [active] = activePermits(permits, now);
  const { workRules } = site.parking;
  // * Para quien hace la obra: antes de registrar el permiso y mientras dura.
  const rulesNotice = workRules && holder && (active || enabled) && (
    <WorkRulesNotice
      rules={workRules}
      email={await getAdministrationContactEmail()}
      subject={`Autorización de obra en ${unit.label}`}
      registered={Boolean(active)}
    />
  );
  if (active)
    return (
      <section aria-labelledby="permiso-obra" className="space-y-3">
        <h2 id="permiso-obra" className="text-lg font-semibold">
          Permiso por obra
        </h2>
        <WorkPermitCard
          item={workPermitItem(active, now)}
          endAction={holder ? endWorkPermitAction : undefined}
          pauseDays={PERMIT_PAUSE_DAYS}
          maxReasonLength={MAX_PERMIT_REASON}
        />
        {rulesNotice}
      </section>
    );
  if (!enabled || !holder) return null;

  const today = localDate(now, site.timeZone);
  const pauseEnd = permitPauseEnd(permits, site.timeZone);
  const startDays = permitStartDays(today, pauseEnd);
  const { maxActivePerUnit } = await getParkingRules();
  const full = currentForUnit(mine, unit.id, now).length >= maxActivePerUnit;
  const plate = (await getVehicles({ unitId: unit.id }))[0]?.plate;
  return (
    <AddDisclosure id="permiso-obra" label="¿Tienes una obra en tu casa?">
      <p className="max-w-prose text-sm text-muted">
        Si la obra no te deja usar tu estacionamiento, registra uno de visitas hasta por 2 semanas. Cuenta como una de
        tus {maxActivePerUnit} reservas. Al terminar, pasan {PERMIT_PAUSE_DAYS} días antes de poder registrar otro; si
        la obra se alarga, la administración puede extenderlo.
      </p>
      {rulesNotice}
      {!startDays.length && pauseEnd ? (
        <Alert severity="info">
          Podrás registrar otro permiso desde el {dayLabel(pauseEnd, today, site.locale)}. Si lo necesitas antes, pídelo
          a la administración.
        </Alert>
      ) : full ? (
        <Alert severity="warning">{unitLimitMessage(maxActivePerUnit)}</Alert>
      ) : (
        <WorkPermitForm
          key={unit.id}
          action={createWorkPermitAction}
          unit={{ id: unit.id }}
          spots={ownPermitSpots()}
          busy={busy}
          startDays={startDays}
          defaultPlate={plate && formatPlate(plate)}
          now={now.toISOString()}
          locale={site.locale}
          timeZone={site.timeZone}
          submitLabel="Registrar permiso"
        />
      )}
    </AddDisclosure>
  );
}

const noticeIcons: Record<ParkingNoticeIcon, typeof CarIcon> = {
  visitors: CarIcon,
  works: WrenchIcon,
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
