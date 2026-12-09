import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { site } from "@/lib/site";
import { getUpcomingEvents } from "@/lib/data";
import { localDate } from "@/lib/datetime";
import { moduleHrefs } from "@/lib/navigation";
import { can } from "@/lib/roles";
import { getNow, getSession, getVisibleModules } from "@/lib/session";
import { visibleUpcomingEvents } from "@/lib/wall";
import { Container } from "@/components/layout/Container";
import { UpcomingEventCard } from "@/components/wall/UpcomingEventCard";
import { UpcomingEventForm } from "@/components/wall/UpcomingEventForm";
import { createUpcomingEventAction, deleteUpcomingEventAction } from "../actions";
import { upcomingEventItem } from "../view";
import { SkeletonForm, SkeletonPage, SkeletonSection } from "@/components/ui/Skeleton";
import { BackLink } from "@/components/ui/BackLink";

export const metadata: Metadata = {
  title: "Próximo evento",
};

/** Para quien publica en el muro: el aviso del próximo evento en el inicio de todos. */
export default function UpcomingEventPage() {
  if (!site.modules.wall) notFound();

  return (
    <Container className="space-y-6 py-6 lg:py-10">
      <header>
        <BackLink href={moduleHrefs.wall} to={site.labels.wall} />
        <h1 className="mt-2 text-2xl font-bold tracking-tight lg:text-3xl">Próximo evento</h1>
        <p className="mt-1 text-muted">
          Se muestra en el inicio de todos hasta el día del evento. Es solo un aviso: la inscripción va por el enlace.
        </p>
      </header>
      <Suspense fallback={<UpcomingEventSkeleton />}>
        <UpcomingEventContent />
      </Suspense>
    </Container>
  );
}

async function UpcomingEventContent() {
  const [{ resident }, now, modules] = await Promise.all([getSession(), getNow(), getVisibleModules()]);
  if (!modules.wall || !can(resident.role, "wall:publish")) notFound();
  const upcoming = visibleUpcomingEvents(await getUpcomingEvents(), now, site.timeZone);

  return (
    <>
      {upcoming.map((event) => (
        <UpcomingEventCard
          key={event.id}
          event={upcomingEventItem(event, now)}
          deleteAction={deleteUpcomingEventAction}
        />
      ))}
      <section aria-labelledby="anunciar" className="space-y-3 rounded-3xl bg-surface p-4 sm:p-6">
        <h2 id="anunciar" className="text-lg font-semibold">
          Anunciar un evento
        </h2>
        <UpcomingEventForm minDate={localDate(now, site.timeZone)} action={createUpcomingEventAction} />
      </section>
    </>
  );
}

function UpcomingEventSkeleton() {
  return (
    <SkeletonPage>
      <SkeletonSection card>
        <SkeletonForm fields={5} />
      </SkeletonSection>
    </SkeletonPage>
  );
}
