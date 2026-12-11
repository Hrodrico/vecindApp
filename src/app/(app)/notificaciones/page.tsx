import type { Metadata } from "next";
import { Suspense } from "react";
import { getNotifications, getBoothTerm } from "@/lib/data";
import { notificationFilters, parseNotificationFilter, type NotificationFilter } from "@/lib/app-notifications";
import { getNow, getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { MarkAllReadButton } from "@/components/notifications/MarkAllReadButton";
import { NotificationList } from "@/components/notifications/NotificationList";
import { EmptyState } from "@/components/ui/EmptyState";
import { BellIcon } from "@/components/ui/icons";
import { filterChipClass } from "@/components/ui/filter-styles";
import { Pagination } from "@/components/ui/Pagination";
import { PendingContent, PendingLink, PendingNavigation } from "@/components/ui/PendingNavigation";
import { pageCount, parsePage } from "@/lib/pagination";
import { Skeleton, SkeletonList, SkeletonPage } from "@/components/ui/Skeleton";
import { markAllNotificationsReadAction, openNotificationAction } from "./actions";
import { NOTIFICATIONS_PER_PAGE, notificationContext, notificationItems, notificationsHref } from "./view";

export const metadata: Metadata = {
  title: "Notificaciones",
};

/** Notificaciones de la campana: lo que le avisaron a esta persona, con filtro por leídas y no leídas. */
export default function NotificationsPage({ searchParams }: PageProps<"/notificaciones">) {
  return (
    <Container width="3xl" className="space-y-6 py-6 lg:py-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Notificaciones</h1>
        <p className="mt-1 text-muted">Tus avisos de la app, del más nuevo al más antiguo.</p>
      </header>
      <Suspense fallback={<NotificationsSkeleton />}>
        <NotificationsContent searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

/** Qué dice la página vacía según el filtro. */
const emptyTexts: Record<NotificationFilter, { title: string; description: string }> = {
  all: {
    title: "No tienes notificaciones",
    description:
      "Te avisaremos aquí cuando haya algo nuevo: el estado de tus solicitudes, tus visitas frecuentes o las novedades del muro.",
  },
  unread: { title: "Estás al día", description: "No tienes notificaciones sin leer." },
  read: { title: "Aún no has leído ninguna", description: "Las que abras quedarán aquí." },
};

async function NotificationsContent({ searchParams }: Pick<PageProps<"/notificaciones">, "searchParams">) {
  const [{ resident }, params, now] = await Promise.all([getSession(), searchParams, getNow()]);
  const filter = parseNotificationFilter(params.estado);
  const notifications = await getNotifications(resident.id);
  const all = notificationItems(notifications, filter, notificationContext(resident.role, now), await getBoothTerm());
  // * La campana ya las carga (una consulta por petición): se pagina sobre la misma lista.
  const pages = pageCount(all.length, NOTIFICATIONS_PER_PAGE);
  const page = parsePage(params.pagina, pages);
  const items = all.slice((page - 1) * NOTIFICATIONS_PER_PAGE, page * NOTIFICATIONS_PER_PAGE);
  const param = notificationFilters.find(({ value }) => value === filter)?.param ?? null;
  const hasUnread = notifications.some((notification) => !notification.readAt);

  return (
    <PendingNavigation>
      <div className="flex items-center justify-between gap-3">
        <nav aria-label="Filtrar notificaciones" className="flex min-w-0 flex-wrap gap-2">
          {notificationFilters.map(({ value, label, param }) => (
            <PendingLink
              key={value}
              href={notificationsHref(param)}
              aria-current={value === filter ? "page" : undefined}
              className={filterChipClass(value === filter)}
            >
              {label}
            </PendingLink>
          ))}
        </nav>
        {hasUnread && <MarkAllReadButton action={markAllNotificationsReadAction} />}
      </div>

      <PendingContent
        fallback={
          <SkeletonPage label="Cargando notificaciones…">
            <SkeletonList rows={4} />
          </SkeletonPage>
        }
      >
        <NotificationList
          items={items}
          openAction={openNotificationAction}
          empty={<EmptyState icon={<BellIcon />} {...emptyTexts[filter]} />}
        />
      </PendingContent>

      <Pagination page={page} pageCount={pages} hrefFor={(target) => notificationsHref(param, target)} />
    </PendingNavigation>
  );
}

function NotificationsSkeleton() {
  return (
    <SkeletonPage>
      <div className="flex gap-2">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-11 w-28 rounded-full" />
        ))}
      </div>
      <SkeletonList rows={4} />
    </SkeletonPage>
  );
}
