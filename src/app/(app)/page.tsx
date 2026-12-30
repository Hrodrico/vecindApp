import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { site } from "@/lib/site";
import {
  getAnnouncements,
  getPendingMaintenance,
  getBoothTerm,
  getBusySlots,
  getConciergeShift,
  getEnabledFeatures,
  getExpectedParcels,
  getFrequentVisitors,
  getIndicatorFavorites,
  getParkingReservations,
  getLostPets,
  getPetNotices,
  getPets,
  getParcels,
  getUnits,
  getUpcomingEvents,
  getVisitorEntries,
  getVisitorPasses,
  getWorkPermits,
} from "@/lib/data";
import { HOME_ANNOUNCEMENTS, homeOrder, isCurrent } from "@/lib/announcements";
import { awaitsReview } from "@/lib/frequent-visitors";
import { CONCIERGE_SHIFT_HREF, FREQUENT_REVIEW_HREF, moduleHrefs, PARKING_OCCUPANCY_HREF } from "@/lib/navigation";
import { localDate } from "@/lib/datetime";
import { parcelInstructions } from "@/lib/parcels";
import { parkingChanges, reservedLaterToday, spotStatus } from "@/lib/parking";
import { boothText } from "@/lib/booth-terms";
import { can } from "@/lib/roles";
import { passAwaited } from "@/lib/visitor-passes";
import { roleLabel } from "@/lib/booth-terms";
import { getNow, getSession, getVisibleModules, mustStartShift } from "@/lib/session";
import { AnnouncementCard } from "@/components/announcements/AnnouncementCard";
import { LeafDecoration } from "@/components/brand/LeafDecoration";
import { Container } from "@/components/layout/Container";
import { GoTo } from "@/components/layout/GoTo";
import { ReservationList } from "@/components/parking/ReservationList";
import {
  BadgeIcon,
  ChevronRightIcon,
  MegaphoneIcon,
  PackageIcon,
  PawIcon,
  ParkingIcon,
  WrenchIcon,
} from "@/components/ui/icons";
import { StayAlert } from "@/components/visitors/StayAlert";
import { Alert } from "@/components/ui/Alert";
import { KeptScreen } from "@/components/ui/KeepScreen";
import { RefreshAt } from "@/components/ui/RefreshAt";
import { UpcomingEventCard } from "@/components/wall/UpcomingEventCard";
import { LostPetNotice } from "@/components/pets/LostPetNotice";
import { PetNoticeCard } from "@/components/pets/PetNoticeCard";
import { DISMISSED_LOST_PETS_COOKIE } from "@/lib/pets";
import { announcementItem, announcementViewer } from "./avisos/view";
import { answerPetNoticeAction, dismissLostPetAction } from "./mascotas/actions";
import { lostPetItem, PET_REPORT_HREF, petNoticeItem } from "./mascotas/view";
import { parcelViewer, pendingSummary } from "./encomiendas/view";
import { DISMISSED_EVENTS_COOKIE, visibleUpcomingEvents } from "@/lib/wall";
import { dismissUpcomingEventAction } from "./muro/actions";
import { upcomingEventItem } from "./muro/view";
import { activePermits, permitListItem, reservationListItems } from "./estacionamientos/view";
import { reservationsFromFor, stayAlerts, stayChanges } from "./visitas/view";
import { MAINTENANCE_HREF, MAINTENANCE_TITLE, maintenanceAlertLabel } from "./solicitudes/mantencion/view";
import { maintenanceAlerts } from "@/lib/maintenance";
import { PushInvite } from "@/components/push/PushInvite";
import { FavoriteTile } from "@/components/indicators/FavoriteTile";
import { loadIndicators } from "./indicadores/load";
import { favoriteViews, INDICATORS_HREF, indicatorSections } from "./indicadores/view";
import { pushDeviceProps } from "./perfil/push-view";
import { Skeleton, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";

export default function HomePage() {
  return (
    <>
      <LeafDecoration area="app" />
      <Container className="space-y-6 py-6 lg:py-10">
        <Suspense
          fallback={
            <>
              {/* * Al venir del ingreso, del aviso de privacidad o del turno, sigue esa pantalla en vez del esqueleto. */}
              <KeptScreen />
              <HomeSkeleton />
            </>
          }
        >
          <HomeContent />
        </Suspense>
      </Container>
    </>
  );
}

async function HomeContent() {
  const [session, now, modules, features, term] = await Promise.all([
    getSession(),
    getNow(),
    getVisibleModules(),
    getEnabledFeatures(),
    getBoothTerm(),
  ]);
  const { resident, unit } = session;
  /**
   * * La caseta sin nadie de turno abre la app en el turno: identificarse es lo primero de cada turno. No obliga:
   * * "Seguir sin identificarme" la deja en el inicio hasta el próximo cambio de turno.
   */
  if (await mustStartShift(resident))
    return (
      <GoTo key={crypto.randomUUID()} href={CONCIERGE_SHIFT_HREF}>
        <HomeSkeleton />
      </GoTo>
    );
  // * Del resto de las viviendas solo se sabe qué horarios están ocupados (privacidad).
  const [busy, mine, permits] = modules.parking
    ? await Promise.all([
        getBusySlots(now),
        unit ? getParkingReservations({ from: now, unitId: unit.id }) : [],
        unit ? getWorkPermits({ unitId: unit.id }) : [],
      ])
    : [[], [], []];
  // * Conserjería ve en el inicio cuántas visitas siguen dentro y cuántas tienen el plazo vencido o por vencer.
  const insideEntries =
    modules.visitors && can(resident, "visitors:manage") ? await getVisitorEntries({ open: true }) : undefined;
  const inside = insideEntries?.length;
  const today = localDate(now, site.timeZone);
  const expected =
    insideEntries && features.visitorsPass
      ? (await getVisitorPasses({ from: today, to: today })).filter((pass) => passAwaited(pass, today)).length
      : 0;
  const stayReservations = insideEntries
    ? await getParkingReservations({ from: reservationsFromFor(insideEntries, now) })
    : [];
  const alerts = insideEntries ? stayAlerts(insideEntries, stayReservations, now) : undefined;
  // * La tarjeta de estacionamientos y el aviso de plazos cambian con la hora: se vuelven a leer en ese momento.
  const changes = [
    ...parkingChanges([...busy, ...mine], now),
    ...(insideEntries ? stayChanges(insideEntries, stayReservations, now) : []),
  ];
  // * Aviso del próximo evento (muro): hasta el día del evento, salvo que el vecino lo haya ocultado.
  // * La gestión ve en el inicio las solicitudes de mantención urgentes y las vencidas (pasó su plazo).
  const maintenance =
    modules.maintenance && can(resident, "maintenance:manage")
      ? maintenanceAlerts(
          await getPendingMaintenance({ id: resident.id, unitIds: [], manager: true }),
          now,
          site.maintenance.dueHours,
        )
      : { urgent: 0, overdue: 0 };
  // * La administración ve cuántas visitas frecuentes (o patentes nuevas) esperan su visto bueno.
  const frequentToReview =
    features.visitorsFrequent && can(resident, "frequent-visitors:review")
      ? (await getFrequentVisitors({ statuses: ["pending", "approved"] })).filter(awaitsReview).length
      : 0;
  // * Encomiendas: la caseta ve cuántas hay por entregar; el vecino, solo las suyas y si tiene alguna por retirar.
  const handlesParcels = can(resident, "parcels:manage");
  const parcels = modules.parcels
    ? await getParcels({ viewer: parcelViewer(session), status: "pending", own: !handlesParcels })
    : [];
  const instructions =
    modules.parcels && handlesParcels
      ? parcelInstructions(await getExpectedParcels({}), localDate(now, site.timeZone)).length
      : 0;
  // * Avisos vigentes. La caseta, que es quien los publica, ve solo el acceso con cuántos hay.
  const announcementsViewer = announcementViewer(session, now);
  const announcements = modules.announcements
    ? (await getAnnouncements(announcementsViewer)).filter((item) => isCurrent(item, today))
    : [];
  const dismissed = ((await cookies()).get(DISMISSED_EVENTS_COOKIE)?.value ?? "").split(",");
  const events = modules.wall
    ? visibleUpcomingEvents(await getUpcomingEvents(), now, site.timeZone).filter(
        (event) => !dismissed.includes(event.id),
      )
    : [];
  // * Mascotas perdidas: cada persona cierra con la X las que no le interesan (la campana sigue llevando a la ficha).
  const hiddenLost = ((await cookies()).get(DISMISSED_LOST_PETS_COOKIE)?.value ?? "").split(",");
  const lostPets = modules.pets
    ? (await getLostPets()).filter((pet) => !hiddenLost.includes(pet.id) && pet.unitId !== unit?.id)
    : [];
  const lostUnits = lostPets.length ? await getUnits() : [];
  // * Avisos a la casa por su mascota: van primero, porque esperan una respuesta.
  const openNotices = modules.pets && session.units.length ? await getPetNotices({ open: true }) : [];
  const ownPets = openNotices.length
    ? (await Promise.all(session.units.map(({ id }) => getPets({ unitId: id })))).flat()
    : [];
  const petNotices = openNotices.flatMap((notice) => {
    const pet = ownPets.find((item) => item.id === notice.petId);
    return pet ? [petNoticeItem(notice, pet, { units: session.units, now, term, livesThere: true })] : [];
  });
  const freeNow = site.parking.spots.filter((spot) => spotStatus(spot.id, busy, now).state === "free").length;
  /**
   * * La cuenta de la caseta es compartida: no se le dice "Hola, Conserjería". Saluda al conserje de turno, si lo hay,
   * * y si no el título es el nombre del perfil. Para la caseta, Visitas es lo diario: va primero y destacada.
   */
  const booth = resident.role === "concierge";
  const shift = booth && features.conciergeShift ? await getConciergeShift() : null;
  const greeting = booth
    ? shift
      ? `Hola, ${shift.name.split(" ")[0]}`
      : roleLabel(resident.role, term)
    : `Hola, ${resident.name.split(" ")[0]}`;
  const eyebrow = unit?.label ?? (booth && !shift ? undefined : roleLabel(resident.role, term));

  const push = await pushDeviceProps();

  const parkingCard = modules.parking && (
    <AccessCard
      key="parking"
      href={!unit && can(resident, "parking:view-all") ? PARKING_OCCUPANCY_HREF : moduleHrefs.parking}
      icon={<ParkingIcon />}
      title={site.labels.parking}
      detail={`${freeNow} de ${site.parking.spots.length} libres ahora${unit ? " · Reservar" : " · Ver ocupación"}`}
      extra={reservedLaterToday(busy, now, site.timeZone)}
      tone={booth ? "default" : "primary"}
    />
  );
  const visitorsCard = inside !== undefined && (
    <AccessCard
      key="visitors"
      href={moduleHrefs.visitors}
      icon={<BadgeIcon />}
      title={site.labels.visitors}
      detail={`${inside === 1 ? "1 visita dentro" : `${inside} visitas dentro`} · Registrar ingreso o salida`}
      extra={expected > 0 ? `${expected === 1 ? "1 autorizada" : `${expected} autorizadas`} por llegar hoy` : undefined}
      tone={booth ? "primary" : "default"}
    />
  );

  const parcelsCard = modules.parcels && (handlesParcels || parcels.length > 0) && (
    <AccessCard
      key="parcels"
      href={moduleHrefs.parcels}
      icon={<PackageIcon />}
      title={site.labels.parcels}
      detail={
        handlesParcels
          ? pendingSummary(parcels, now, instructions)
          : parcels.length === 1
            ? "Tienes 1 por retirar"
            : `Tienes ${parcels.length} por retirar`
      }
      tone={handlesParcels ? "default" : "notice"}
    />
  );

  // * Quien ve una mascota suelta no siempre sabe que se avisa en Mascotas.
  const petReportCard = modules.pets && unit && (
    <AccessCard
      key="pet-report"
      href={PET_REPORT_HREF}
      icon={<PawIcon />}
      title="Vi una mascota suelta"
      detail={boothText("Avísale a la conserjería, sin tu nombre", term)}
      tone="default"
    />
  );

  const announcementsCard = booth && modules.announcements && (
    <AccessCard
      key="announcements"
      href={moduleHrefs.announcements}
      icon={<MegaphoneIcon />}
      title={site.labels.announcements}
      detail={`${announcements.length === 1 ? "1 vigente" : `${announcements.length} vigentes`} · Publicar un aviso`}
      tone="default"
    />
  );

  return (
    <>
      <RefreshAt at={changes} />
      <header>
        {eyebrow && <p className="text-sm font-semibold text-accent-text">{eyebrow}</p>}
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">{greeting}</h1>
      </header>

      {petNotices.map((notice) => (
        <PetNoticeCard key={notice.id} notice={notice} answerAction={answerPetNoticeAction} />
      ))}

      {/* * Que no crea que la app falla: sabe por qué no ve los botones de comentar o gestionar. */}
      {resident.blocked && (
        <Alert severity="info">
          <span className="font-semibold">Tu cuenta tiene acceso limitado.</span> Puedes usar lo de tu vivienda, pero no
          comentar, reaccionar ni gestionar. Para más información, escribe a la administración del sistema.
        </Alert>
      )}

      {/* * Lo mismo: sabe por qué ya no ve lo de su casa. */}
      {resident.absentOwner && (
        <Alert severity="info">
          <span className="font-semibold">Tu casa está arrendada.</span> Aquí te enteras de lo que pasa en la comunidad.
          Lo de la casa lo ve y lo maneja quien vive en ella. Si vuelves a vivir ahí, avísale a la administración.
        </Alert>
      )}

      {!booth && announcements.length > 0 && (
        <section aria-labelledby="avisos" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 id="avisos" className="font-semibold">
              {site.labels.announcements}
            </h2>
            <Link
              href={moduleHrefs.announcements}
              className="-my-2 flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:underline"
            >
              {announcements.length > HOME_ANNOUNCEMENTS ? `Ver los ${announcements.length}` : "Ver todos"}
              <span className="sr-only"> los avisos</span>
              <ChevronRightIcon aria-hidden className="h-4 w-4" />
            </Link>
          </div>
          <ul className="space-y-3">
            {homeOrder(announcements)
              .slice(0, HOME_ANNOUNCEMENTS)
              .map((item) => (
                <li key={item.id}>
                  <AnnouncementCard
                    headingLevel={3}
                    // * Sin el detalle: en el inicio basta con saber qué pasa y cuándo.
                    item={{ ...announcementItem(item, { viewer: announcementsViewer, now, term }), excerpt: undefined }}
                  />
                </li>
              ))}
          </ul>
        </section>
      )}

      {events.map((event) => (
        <UpcomingEventCard
          key={event.id}
          event={upcomingEventItem(event, now)}
          dismissAction={dismissUpcomingEventAction}
        />
      ))}

      {lostPets.map((pet) => (
        <LostPetNotice key={pet.id} pet={lostPetItem(pet, lostUnits, now)} dismissAction={dismissLostPetAction} />
      ))}

      {push && <PushInvite {...push} />}

      {alerts && <StayAlert {...alerts} hint="Revísalas en Visitas." />}

      {/**
       * * En computador, dos columnas: a lo ancho cada tarjeta medía ~1000 px y el chevron quedaba lejos. La que
       * * queda sola en su fila (la última, si son impares; ej: el vecino solo ve Estacionamientos) usa ambas.
       */}
      <div className="grid gap-4 lg:grid-cols-2">
        {booth
          ? [visitorsCard, parcelsCard, announcementsCard, parkingCard]
          : [parkingCard, visitorsCard, parcelsCard, petReportCard]}

        {(maintenance.urgent > 0 || maintenance.overdue > 0) && (
          <AccessCard
            href={MAINTENANCE_HREF}
            icon={<WrenchIcon />}
            title={MAINTENANCE_TITLE}
            detail={maintenanceAlertLabel(maintenance)}
            tone="danger"
          />
        )}

        {frequentToReview > 0 && (
          <AccessCard
            href={FREQUENT_REVIEW_HREF}
            icon={<BadgeIcon />}
            title="Visitas frecuentes"
            detail={frequentToReview === 1 ? "1 solicitud por aprobar" : `${frequentToReview} solicitudes por aprobar`}
            tone="notice"
          />
        )}
      </div>

      {/* * Sin favoritos no ocupa lugar: por eso sin esqueleto, que aparecería y se iría. */}
      {modules.indicators && (
        <Suspense fallback={null}>
          <FavoriteIndicators personId={resident.id} />
        </Suspense>
      )}

      {modules.parking && unit && (
        <section aria-labelledby="tus-reservas" className="space-y-3">
          <h2 id="tus-reservas" className="font-semibold">
            Tus reservas
          </h2>
          <ReservationList
            items={[
              ...activePermits(permits, now).map((permit) => permitListItem(permit, now)),
              ...reservationListItems(mine, now),
            ]}
            emptyText="Tu vivienda no tiene reservas vigentes."
          />
        </section>
      )}
    </>
  );
}

/** Los indicadores favoritos de la persona (hasta 4), con enlace a cada gráfico. */
async function FavoriteIndicators({ personId }: { personId: string }) {
  const keys = await getIndicatorFavorites(personId);
  if (keys.length === 0) return null;
  const { loaded } = await loadIndicators();
  if (!loaded) return null;
  const favorites = favoriteViews(indicatorSections(loaded.data, loaded.ctx), keys);
  if (favorites.length === 0) return null;
  return (
    <section aria-labelledby="tus-indicadores" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="tus-indicadores" className="font-semibold">
          Tus indicadores
        </h2>
        <Link
          href={INDICATORS_HREF}
          className="-my-2 flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:underline"
        >
          Ver todos
          <span className="sr-only"> los indicadores</span>
          <ChevronRightIcon aria-hidden className="h-4 w-4" />
        </Link>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {favorites.map((item) => (
          <li key={item.key}>
            <FavoriteTile
              href={item.href}
              area={item.area}
              title={item.title}
              value={item.value}
              detail={item.detail}
              bars={item.bars}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

const cardTones = {
  primary: { card: "bg-primary text-primary-foreground", icon: "", detail: "opacity-90" },
  default: { card: "border border-border bg-surface", icon: "text-primary", detail: "text-muted" },
  danger: { card: "border border-danger bg-background", icon: "text-danger", detail: "font-semibold text-danger" },
  notice: { card: "border border-primary bg-background", icon: "text-primary", detail: "text-muted" },
} as const;

/** Acceso a un módulo desde el inicio: ícono, nombre, un dato del momento y el chevron; se mueve como los botones. */
function AccessCard({
  href,
  icon,
  title,
  detail,
  extra,
  tone,
}: {
  href: string;
  icon: ReactNode;
  title: string;
  detail: string;
  /** Segundo dato, en su propia línea. */
  extra?: string;
  tone: keyof typeof cardTones;
}) {
  const style = cardTones[tone];
  return (
    <Link
      href={href}
      className={`flex items-center gap-4 rounded-3xl p-5 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0 active:scale-[0.98] active:shadow-none motion-reduce:transform-none lg:odd:last:col-span-2 ${style.card}`}
    >
      <span aria-hidden className={`shrink-0 [&>svg]:h-10 [&>svg]:w-10 ${style.icon}`}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-semibold">{title}</span>
        <span className={`block text-sm ${style.detail}`}>{detail}</span>
        {extra && <span className={`block text-sm text-balance ${style.detail}`}>{extra}</span>}
      </span>
      <ChevronRightIcon className="h-6 w-6 shrink-0" />
    </Link>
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
