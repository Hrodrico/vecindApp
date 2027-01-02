import { Suspense } from "react";
import { roleLabel } from "@/lib/booth-terms";
import { getBoothTerm, getConciergesOnDuty, getConciergeShift, getEnabledFeatures } from "@/lib/data";
import { CONCIERGE_SHIFT_HREF } from "@/lib/navigation";
import { getNow, getSession, getVisibleModules, mustStartShift } from "@/lib/session";
import { LeafDecoration } from "@/components/brand/LeafDecoration";
import { OnDutyCard } from "@/components/concierge/OnDutyCard";
import { Container } from "@/components/layout/Container";
import { GoTo } from "@/components/layout/GoTo";
import { ReservationList } from "@/components/parking/ReservationList";
import { LostPetNotice } from "@/components/pets/LostPetNotice";
import { PetNoticeCard } from "@/components/pets/PetNoticeCard";
import { PushInvite } from "@/components/push/PushInvite";
import { Alert } from "@/components/ui/Alert";
import { KeptScreen } from "@/components/ui/KeepScreen";
import { RefreshAt } from "@/components/ui/RefreshAt";
import { Skeleton, SkeletonList, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { StayAlert } from "@/components/visitors/StayAlert";
import { UpcomingEventCard } from "@/components/wall/UpcomingEventCard";
import { FavoriteIndicators } from "./_inicio/FavoriteIndicators";
import { HomeAnnouncements } from "./_inicio/HomeAnnouncements";
import { HomeCards } from "./_inicio/HomeCards";
import { loadHome } from "./_inicio/load";
import { onDutyChanges, onDutyItems } from "./conserjes/view";
import { activePermits, permitListItem, reservationListItems } from "./estacionamientos/view";
import { answerPetNoticeAction, dismissLostPetAction } from "./mascotas/actions";
import { lostPetItem } from "./mascotas/view";
import { dismissUpcomingEventAction } from "./muro/actions";
import { upcomingEventItem } from "./muro/view";
import { pushDeviceProps } from "./perfil/push-view";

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
  const booth = resident.role === "concierge";
  const [home, shift, push, onDuty] = await Promise.all([
    loadHome({ session, now, modules, features, term }),
    booth && features.conciergeShift ? getConciergeShift() : null,
    pushDeviceProps(),
    // * La caseta ya sabe quién está de turno: lo dice su header.
    !booth && features.conciergeOnDuty ? getConciergesOnDuty() : null,
  ]);
  const { mine, permits, alerts, changes, events, lostPets, lostUnits, petNotices } = home;
  /**
   * * La cuenta de la caseta es compartida: no se le dice "Hola, Conserjería". Saluda al conserje de turno, si lo hay,
   * * y si no el título es el nombre del perfil. Para la caseta, Visitas es lo diario: va primero y destacada.
   */
  const greeting = booth
    ? shift
      ? `Hola, ${shift.name.split(" ")[0]}`
      : roleLabel(resident.role, term)
    : `Hola, ${resident.name.split(" ")[0]}`;
  const eyebrow = unit?.label ?? (booth && !shift ? undefined : roleLabel(resident.role, term));

  const lostPetNotices = lostPets.map((pet) => (
    <LostPetNotice key={pet.id} pet={lostPetItem(pet, lostUnits, now)} dismissAction={dismissLostPetAction} />
  ));

  return (
    <>
      <RefreshAt at={onDuty ? [...changes, ...onDutyChanges(onDuty)] : changes} />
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

      {!booth && <HomeAnnouncements home={home} />}

      {/* * La caseta puede ver pasar a la mascota: para ella va antes de los accesos. */}
      {booth && lostPetNotices}

      {alerts && <StayAlert {...alerts} hint="Revísalas en Visitas." />}

      {/* * Los accesos van antes que lo informativo: es a lo que se entra todos los días. */}
      <HomeCards home={home} booth={booth} />

      {onDuty && <OnDutyCard items={onDutyItems(onDuty, term)} headingClass="text-base" />}

      {events.map((event) => (
        <UpcomingEventCard
          key={event.id}
          event={upcomingEventItem(event, now)}
          dismissAction={dismissUpcomingEventAction}
        />
      ))}

      {!booth && lostPetNotices}

      {push && <PushInvite {...push} />}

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
