import type { Metadata } from "next";
import { Suspense } from "react";
import { getNotifications } from "@/lib/data";
import { notificationFilters, parseNotificationFilter, type NotificationFilter } from "@/lib/app-notifications";
import { getNow, getSession } from "@/lib/session";
import { Container } from "@/components/layout/Container";
import { NotificationList } from "@/components/notifications/NotificationList";
import { ActionForm } from "@/components/ui/ActionForm";
import { EmptyState } from "@/components/ui/EmptyState";
import { BellIcon } from "@/components/ui/icons";
import { PendingContent, PendingLink, PendingNavigation } from "@/components/ui/PendingNavigation";
import { Skeleton, SkeletonList, SkeletonPage } from "@/components/ui/Skeleton";
import { markAllNotificationsReadAction, openNotificationAction } from "./actions";
import { notificationContext, notificationItems, notificationsHref } from "./view";

export const metadata: Metadata = {
  title: "Notificaciones",
};

/** Notificaciones de la campana: lo que le avisaron a esta persona, con filtro por leídas y no leídas. */
export default function NotificationsPage({ searchParams }: PageProps<"/notificaciones">) {
  return (
    <Container className="max-w-3xl space-y-6 py-6 lg:py-10">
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

const chip = (active: boolean) =>
  `inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm font-semibold transition ${
    active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-surface"
  }`;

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
  const items = notificationItems(notifications, filter, notificationContext(resident.role, now));
  const hasUnread = notifications.some((notification) => !notification.readAt);

  return (
    <PendingNavigation>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filtrar notificaciones" className="flex gap-2 overflow-x-auto pb-1">
          {notificationFilters.map(({ value, label, param }) => (
            <PendingLink
              key={value}
              href={notificationsHref(param)}
              aria-current={value === filter ? "page" : undefined}
              className={chip(value === filter)}
            >
              {label}
            </PendingLink>
          ))}
        </nav>
        {hasUnread && (
          <ActionForm action={markAllNotificationsReadAction}>
            <button
              type="submit"
              className="min-h-11 rounded-full border border-border px-4 text-sm font-semibold transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:border-accent not-disabled:hover:bg-accent/15 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none"
            >
              Marcar todas como leídas
            </button>
          </ActionForm>
        )}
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
