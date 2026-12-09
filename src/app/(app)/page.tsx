import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import {
  getPendingMaintenance,
  getBoothTerm,
  getBusySlots,
  getConciergeShift,
  getEnabledFeatures,
  getEnabledModules,
  getFrequentVisitors,
  getParkingReservations,
  getUpcomingEvents,
  getVisitorEntries,
} from "@/lib/data";
import { awaitsReview } from "@/lib/frequent-visitors";
import { CONCIERGE_SHIFT_HREF, FREQUENT_REVIEW_HREF, moduleHrefs, PARKING_OCCUPANCY_HREF } from "@/lib/navigation";
import { CONCIERGE_SHIFT_SKIP_COOKIE } from "@/lib/concierges";
import { spotStatus } from "@/lib/parking";
import { can } from "@/lib/roles";
import { roleLabel } from "@/lib/booth-terms";
import { getNow, getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { ReservationList } from "@/components/parking/ReservationList";
import { BadgeIcon, ChevronRightIcon, ParkingIcon, WrenchIcon } from "@/components/ui/icons";
import { StayAlert } from "@/components/visitors/StayAlert";
import { Alert } from "@/components/ui/Alert";
import { UpcomingEventCard } from "@/components/wall/UpcomingEventCard";
import { DISMISSED_EVENTS_COOKIE, visibleUpcomingEvents } from "@/lib/wall";
import { dismissUpcomingEventAction } from "./muro/actions";
import { upcomingEventItem } from "./muro/view";
import { reservationListItems } from "./estacionamientos/view";
import { reservationsFromFor, stayAlerts } from "./visitas/view";
import { MAINTENANCE_HREF, MAINTENANCE_TITLE, maintenanceAlertLabel } from "./solicitudes/mantencion/view";
import { maintenanceAlerts } from "@/lib/maintenance";
import { Skeleton, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";

export default function HomePage() {
  return (
    <Container className="space-y-6 py-6 lg:py-10">
      <Suspense fallback={<HomeSkeleton />}>
        <HomeContent />
      </Suspense>
    </Container>
  );
}

async function HomeContent() {
  const [{ resident, unit }, now, modules, features, term] = await Promise.all([
    getSession(),
    getNow(),
    getEnabledModules(),
    getEnabledFeatures(),
    getBoothTerm(),
  ]);
  /**
   * * La caseta sin nadie de turno abre la app en el turno: identificarse es lo primero de cada turno. No obliga:
   * * "Seguir sin identificarme" la deja en el inicio hasta el próximo cambio de turno.
   */
  if (
    resident.role === "concierge" &&
    features.conciergeShift &&
    !(await cookies()).has(CONCIERGE_SHIFT_SKIP_COOKIE) &&
    !(await getConciergeShift())
  )
    redirect(CONCIERGE_SHIFT_HREF);
  // * Del resto de las viviendas solo se sabe qué horarios están ocupados (privacidad).
  const [busy, mine] = modules.parking
    ? await Promise.all([getBusySlots(now), unit ? getParkingReservations({ from: now, unitId: unit.id }) : []])
    : [[], []];
  // * Conserjería ve en el inicio cuántas visitas siguen dentro y cuántas tienen el plazo vencido o por vencer.
  const insideEntries =
    modules.visitors && can(resident.role, "visitors:manage") ? await getVisitorEntries({ open: true }) : undefined;
  const inside = insideEntries?.length;
  const alerts = insideEntries
    ? stayAlerts(insideEntries, await getParkingReservations({ from: reservationsFromFor(insideEntries, now) }), now)
    : undefined;
  // * Aviso del próximo evento (muro): hasta el día del evento, salvo que el vecino lo haya ocultado.
  // * La gestión ve en el inicio las solicitudes de mantención urgentes y las vencidas (pasó su plazo).
  const maintenance =
    modules.maintenance && can(resident.role, "maintenance:manage")
      ? maintenanceAlerts(
          await getPendingMaintenance({ id: resident.id, unitIds: [], manager: true }),
          now,
          site.maintenance.dueHours,
        )
      : { urgent: 0, overdue: 0 };
  // * La administración ve cuántas visitas frecuentes (o patentes nuevas) esperan su visto bueno.
  const frequentToReview =
    features.visitorsFrequent && can(resident.role, "frequent-visitors:review")
      ? (await getFrequentVisitors({ statuses: ["pending", "approved"] })).filter(awaitsReview).length
      : 0;
  const dismissed = ((await cookies()).get(DISMISSED_EVENTS_COOKIE)?.value ?? "").split(",");
  const events = modules.wall
    ? visibleUpcomingEvents(await getUpcomingEvents(), now, site.timeZone).filter(
        (event) => !dismissed.includes(event.id),
      )
    : [];
  const freeNow = site.parking.spots.filter((spot) => spotStatus(spot.id, busy, now).state === "free").length;

  return (
    <>
      <header>
        <p className="text-sm font-semibold text-accent-text">{unit?.label ?? roleLabel(resident.role, term)}</p>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Hola, {resident.name.split(" ")[0]}</h1>
        <p className="mt-1 text-muted">{site.tagline}</p>
      </header>

      {/* * Que no crea que la app falla: sabe por qué no ve los botones de comentar o gestionar. */}
      {resident.blocked && (
        <Alert severity="info">
          <span className="font-semibold">Tu cuenta tiene acceso limitado.</span> Puedes usar lo de tu vivienda, pero no
          comentar, reaccionar ni gestionar. Para más información, escribe a la administración del sistema.
        </Alert>
      )}

      {events.map((event) => (
        <UpcomingEventCard
          key={event.id}
          event={upcomingEventItem(event, now)}
          dismissAction={dismissUpcomingEventAction}
        />
      ))}

      {modules.parking && (
        <section aria-labelledby="estacionamientos" className="space-y-3">
          <Link
            href={!unit && can(resident.role, "parking:view-all") ? PARKING_OCCUPANCY_HREF : moduleHrefs.parking}
            className="flex items-center gap-4 rounded-3xl bg-primary p-5 text-primary-foreground transition hover:opacity-90 active:scale-[0.98] motion-reduce:active:scale-100"
          >
            <ParkingIcon className="h-10 w-10 shrink-0" />
            <span className="flex-1">
              <span id="estacionamientos" className="block text-lg font-semibold">
                {site.labels.parking}
              </span>
              <span className="block text-sm opacity-90">
                {freeNow} de {site.parking.spots.length} libres ahora
                {unit ? " · Reservar" : " · Ver ocupación"}
              </span>
            </span>
            <ChevronRightIcon className="h-6 w-6 shrink-0" />
          </Link>

          {unit && (
            <>
              <h2 className="pt-2 font-semibold">Tus reservas</h2>
              <ReservationList
                items={reservationListItems(mine, now)}
                emptyText="Tu vivienda no tiene reservas vigentes."
                emptyHint="Cuando reserves un estacionamiento de visitas, aparecerá aquí."
              />
            </>
          )}
        </section>
      )}

      {alerts && <StayAlert {...alerts} hint="Revísalas en Visitas." />}

      {inside !== undefined && (
        <Link
          href={moduleHrefs.visitors}
          className="flex items-center gap-4 rounded-3xl border border-border bg-surface p-5 transition active:scale-[0.98] motion-reduce:active:scale-100"
        >
          <BadgeIcon className="h-10 w-10 shrink-0 text-primary" />
          <span className="flex-1">
            <span className="block text-lg font-semibold">{site.labels.visitors}</span>
            <span className="block text-sm text-muted">
              {inside === 1 ? "1 visita dentro" : `${inside} visitas dentro`} · Registrar ingreso o salida
            </span>
          </span>
          <ChevronRightIcon className="h-6 w-6 shrink-0" />
        </Link>
      )}

      {(maintenance.urgent > 0 || maintenance.overdue > 0) && (
        <Link
          href={MAINTENANCE_HREF}
          className="flex items-center gap-4 rounded-3xl border border-danger bg-background p-5 transition active:scale-[0.98] motion-reduce:active:scale-100"
        >
          <WrenchIcon className="h-10 w-10 shrink-0 text-danger" />
          <span className="flex-1">
            <span className="block text-lg font-semibold">{MAINTENANCE_TITLE}</span>
            <span className="block text-sm font-semibold text-danger">{maintenanceAlertLabel(maintenance)}</span>
          </span>
          <ChevronRightIcon className="h-6 w-6 shrink-0" />
        </Link>
      )}

      {frequentToReview > 0 && (
        <Link
          href={FREQUENT_REVIEW_HREF}
          className="flex items-center gap-4 rounded-3xl border border-primary bg-background p-5 transition active:scale-[0.98] motion-reduce:active:scale-100"
        >
          <BadgeIcon className="h-10 w-10 shrink-0 text-primary" />
          <span className="flex-1">
            <span className="block text-lg font-semibold">Visitas frecuentes</span>
            <span className="block text-sm text-muted">
              {frequentToReview === 1 ? "1 solicitud por aprobar" : `${frequentToReview} solicitudes por aprobar`}
            </span>
          </span>
          <ChevronRightIcon className="h-6 w-6 shrink-0" />
        </Link>
      )}
    </>
  );
}

function HomeSkeleton() {
  return (
    <SkeletonPage>
      <div className="space-y-2">
        <Skeleton className="h-4 w-20 rounded" />
        <Skeleton className="h-8 w-48 rounded-lg" />
      </div>
      <SkeletonSection>
        <Skeleton className="h-24 rounded-3xl" />
        <SkeletonList rows={2} />
      </SkeletonSection>
    </SkeletonPage>
  );
}
