import { site } from "@/lib/site";
import {
  filterNotifications,
  NOTIFICATIONS_HREF,
  notificationView,
  type NotificationContext,
  type NotificationFilter,
} from "@/lib/app-notifications";
import { formatMoment, formatRange, localDate } from "@/lib/datetime";
import {
  ADMIN_HREF,
  announcementHref,
  logbookHref,
  CERTIFICATE_ADMIN_HREF,
  CONCIERGES_HREF,
  FREQUENT_REVIEW_HREF,
  FREQUENT_VISITORS_HREF,
  moduleHrefs,
  parcelHref,
  PARKING_OCCUPANCY_HREF,
  petHref,
  PROFILE_HREF,
} from "@/lib/navigation";
import { courierLabel } from "@/lib/parcels";
import { can, type Actor } from "@/lib/roles";
import { passFullDay } from "@/lib/visitor-passes";
import { boothText, DEFAULT_BOOTH_TERM, type BoothTerm } from "@/lib/booth-terms";
import type { AppNotification } from "@/types/content";
import type { NotificationItem } from "@/components/notifications/NotificationList";
import { features } from "../administracion/toggles";
import { NEIGHBORS_HREF } from "../administracion/vecinos/view";
import { wallPostHref } from "../muro/view";
import { maintenanceHref } from "../solicitudes/mantencion/view";

/** Lo que la base no sabe: nombres de la config, fechas en la zona del condominio y a dónde lleva cada aviso. */
export function notificationContext(actor: Actor, now: Date): NotificationContext {
  return {
    spotLabel: (spotId) => site.parking.spots.find((spot) => spot.id === spotId)?.label ?? spotId,
    rangeLabel: (startsAt, endsAt) =>
      formatRange(new Date(startsAt), new Date(endsAt), now, site.locale, site.timeZone),
    courierLabel: (courier, other) => courierLabel(site.parcels.couriers, courier, other),
    dateLabel: notificationDate,
    dayLabel: (date) => passFullDay(date, site.locale),
    // * "Gestionar solicitudes" → "gestionar solicitudes": va dentro de una frase.
    committeeCan: (actor.committeeGrants ?? []).map((key) => {
      const { label } = features[key];
      return label.charAt(0).toLowerCase() + label.slice(1);
    }),
    hrefs: {
      maintenance: maintenanceHref,
      wallPost: wallPostHref,
      pet: petHref,
      pets: moduleHrefs.pets,
      parcel: parcelHref,
      announcement: announcementHref,
      logbook: logbookHref,
      frequentReview: FREQUENT_REVIEW_HREF,
      frequentVisitors: FREQUENT_VISITORS_HREF,
      visitors: moduleHrefs.visitors,
      parking: moduleHrefs.parking,
      parkingOccupancy: PARKING_OCCUPANCY_HREF,
      profile: PROFILE_HREF,
      cloud: `${ADMIN_HREF}#almacenamiento`,
      concierges: CONCIERGES_HREF,
      certificates: CERTIFICATE_ADMIN_HREF,
      // * Conserjería recibe el cambio pero no tiene una página de vecinos: el aviso basta.
      contactChange: can(actor, "residents:manage") ? NEIGHBORS_HREF : null,
    },
  };
}

/** "09/12/2026": una fecha dentro del texto de una notificación. */
export function notificationDate(iso: string): string {
  const [year, month, day] = localDate(new Date(iso), site.timeZone).split("-");
  return `${day}/${month}/${year}`;
}

/** Con `term`, los textos dicen guardia en vez de conserje (como llame el condominio al personal de la caseta). */
export function notificationItems(
  notifications: AppNotification[],
  filter: NotificationFilter,
  context: NotificationContext,
  now: Date,
  term: BoothTerm = DEFAULT_BOOTH_TERM,
): NotificationItem[] {
  return filterNotifications(notifications, filter).map((notification) => {
    const view = notificationView(notification, context);
    return {
      id: notification.id,
      ...view,
      title: boothText(view.title, term),
      body: view.body && boothText(view.body, term),
      dateLabel: formatMoment(new Date(notification.createdAt), now, site.locale, site.timeZone),
      dateTime: notification.createdAt,
      unread: !notification.readAt,
    };
  });
}

/** Notificaciones por página: las de una semana normal caben en la primera. */
export const NOTIFICATIONS_PER_PAGE = 20;

/** La página con su filtro (?estado=…) y su página (?pagina=…), solo si no son los de por defecto. */
export function notificationsHref(param: string | null, page = 1): string {
  const params = new URLSearchParams();
  if (param) params.set("estado", param);
  if (page > 1) params.set("pagina", String(page));
  const query = params.toString();
  return query ? `${NOTIFICATIONS_HREF}?${query}` : NOTIFICATIONS_HREF;
}
