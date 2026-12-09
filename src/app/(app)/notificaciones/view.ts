import { site } from "@/lib/site";
import {
  filterNotifications,
  NOTIFICATIONS_HREF,
  notificationView,
  type NotificationContext,
  type NotificationFilter,
} from "@/lib/app-notifications";
import { formatRange, localDate } from "@/lib/datetime";
import {
  ADMIN_HREF,
  CONCIERGES_HREF,
  FREQUENT_REVIEW_HREF,
  FREQUENT_VISITORS_HREF,
  moduleHrefs,
  PROFILE_HREF,
} from "@/lib/navigation";
import { can } from "@/lib/roles";
import type { AppNotification, ResidentRole } from "@/types/content";
import type { NotificationItem } from "@/components/notifications/NotificationList";
import { NEIGHBORS_HREF } from "../administracion/vecinos/view";
import { wallPostHref } from "../muro/view";
import { maintenanceHref } from "../solicitudes/mantencion/view";

/** Lo que la base no sabe: nombres de la config, fechas en la zona del condominio y a dónde lleva cada aviso. */
export function notificationContext(role: ResidentRole, now: Date): NotificationContext {
  return {
    spotLabel: (spotId) => site.parking.spots.find((spot) => spot.id === spotId)?.label ?? spotId,
    rangeLabel: (startsAt, endsAt) =>
      formatRange(new Date(startsAt), new Date(endsAt), now, site.locale, site.timeZone),
    hrefs: {
      maintenance: maintenanceHref,
      wallPost: wallPostHref,
      frequentReview: FREQUENT_REVIEW_HREF,
      frequentVisitors: FREQUENT_VISITORS_HREF,
      parking: moduleHrefs.parking,
      profile: PROFILE_HREF,
      cloud: `${ADMIN_HREF}#espacio`,
      concierges: CONCIERGES_HREF,
      // * Conserjería recibe el cambio pero no tiene una página de vecinos: el aviso basta.
      contactChange: can(role, "residents:manage") ? NEIGHBORS_HREF : null,
    },
  };
}

/** "09/12/2026": la fecha de cada notificación, arriba a la derecha. */
export function notificationDate(iso: string): string {
  const [year, month, day] = localDate(new Date(iso), site.timeZone).split("-");
  return `${day}/${month}/${year}`;
}

export function notificationItems(
  notifications: AppNotification[],
  filter: NotificationFilter,
  context: NotificationContext,
): NotificationItem[] {
  return filterNotifications(notifications, filter).map((notification) => ({
    id: notification.id,
    ...notificationView(notification, context),
    dateLabel: notificationDate(notification.createdAt),
    dateTime: notification.createdAt,
    unread: !notification.readAt,
  }));
}

export const notificationsHref = (param: string | null) =>
  param ? `${NOTIFICATIONS_HREF}?estado=${param}` : NOTIFICATIONS_HREF;
