import { statusLabels } from "@/lib/maintenance";
import { petSpeciesLabels } from "@/lib/pets";
import { secureLoginText } from "@/lib/residents";
import { shortName } from "@/lib/wall";
import type { AppNotification, NotificationData, PetSpecies } from "@/types/content";

/**
 * * Notificaciones de la campana: la base guarda el tipo y sus datos, y aquí se arma lo que se lee. Son los
 * * mismos avisos que salen por correo (`lib/notifications.ts`), más los del muro y el espacio en la nube.
 */

export const NOTIFICATIONS_HREF = "/notificaciones";

/** Lo que la app sabe y la base no: nombres de la config, formato de fechas y a dónde lleva cada aviso. */
export type NotificationContext = {
  spotLabel: (spotId: string) => string;
  /** "mañana, 10:00 – 12:00". */
  rangeLabel: (startsAt: string, endsAt: string) => string;
  hrefs: {
    maintenance: (requestId: string) => string;
    wallPost: (postId: string) => string;
    pet: (petId: string) => string;
    frequentReview: string;
    frequentVisitors: string;
    parking: string;
    profile: string;
    cloud: string;
    concierges: string;
    /** A dónde lleva un cambio de contacto; null si el perfil no tiene dónde verlo (conserjería). */
    contactChange: string | null;
  };
};

export type NotificationView = { title: string; body: string; href: string | null };

const quoted = (text: string) => `"${text}"`;
const sentence = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);
const join = (...parts: (string | null | undefined | false)[]) =>
  parts
    .filter((part): part is string => Boolean(part && part.trim()))
    .map((part) => sentence(part.trim()))
    .join(" ");

const contactChangeTitles = {
  phone: "cambió su celular",
  "plate-added": "agregó una patente",
  "plate-removed": "quitó una patente",
} as const;

/** Título, texto y enlace de una notificación. */
export function notificationView(notification: NotificationData, context: NotificationContext): NotificationView {
  const { hrefs } = context;
  switch (notification.kind) {
    case "maintenance-status":
      return {
        title: `Tu solicitud quedó ${statusLabels[notification.status].toLowerCase()}`,
        body: join(quoted(notification.title), notification.note),
        href: hrefs.maintenance(notification.requestId),
      };
    case "maintenance-reply":
      return {
        title: "Te respondieron sobre tu solicitud",
        body: join(`${quoted(notification.title)}: ${notification.message}`),
        href: hrefs.maintenance(notification.requestId),
      };
    case "maintenance-urgent":
      return {
        title: `Mantención urgente: ${notification.title}`,
        body: notification.unitLabel ? `En la ${notification.unitLabel}.` : "En un espacio común.",
        href: hrefs.maintenance(notification.requestId),
      };
    case "frequent-requested":
      return {
        title: `${notification.unitLabel} pide una visita frecuente`,
        body: `${notification.visitorName} espera tu visto bueno.`,
        href: hrefs.frequentReview,
      };
    case "frequent-plate-requested":
      return {
        title: `${notification.unitLabel} pide una patente`,
        body: `${notification.plate} para ${notification.visitorName}, visita frecuente. Espera tu visto bueno.`,
        href: hrefs.frequentReview,
      };
    case "frequent-removed":
      return {
        title: `${notification.unitLabel} dio de baja una visita frecuente`,
        body: `${notification.visitorName} ya no entra sin anunciarse.`,
        href: hrefs.frequentReview,
      };
    case "frequent-plate-removed":
      return {
        title: `${notification.unitLabel} quitó una patente`,
        body: `${notification.plate} de ${notification.visitorName}, visita frecuente.`,
        href: hrefs.frequentReview,
      };
    case "frequent-reviewed":
      return {
        title: notification.approved ? "Visita frecuente aprobada" : "Visita frecuente rechazada",
        body: join(
          notification.approved
            ? `${notification.visitorName} ya entra sin anunciarse`
            : `${notification.visitorName} no quedó en el libro de visitas frecuentes`,
          notification.note,
        ),
        href: hrefs.frequentVisitors,
      };
    case "reservation-cancelled":
      return {
        title: "Te cancelaron una reserva",
        body: `${context.spotLabel(notification.spotId)}, ${context.rangeLabel(notification.startsAt, notification.endsAt)}. La canceló el personal del condominio.`,
        href: hrefs.parking,
      };
    case "secure-login-reset":
      return {
        title: "Se restableció tu ingreso seguro",
        body: join(
          `Se borró tu ${secureLoginText(notification) ?? "ingreso seguro"}: vuelves a entrar con el código del correo`,
          "Si no lo pediste, avisa a la administración",
        ),
        href: hrefs.profile,
      };
    case "contact-change":
      return {
        title: `${shortName(notification.personName)} ${contactChangeTitles[notification.change]}`,
        body: join(notification.unitLabel ? `${notification.unitLabel}: ${notification.value}` : notification.value),
        href: hrefs.contactChange,
      };
    case "wall-post":
      return {
        title: `Nuevo en el muro: ${notification.title}`,
        body: notification.authorName ? `Publicó ${shortName(notification.authorName)}.` : "",
        href: hrefs.wallPost(notification.postId),
      };
    case "cloud-usage":
      return {
        title: "El espacio en la nube pasó el 80 %",
        body: `Base de datos: ${formatPercent(notification.databasePercent)} · Fotos: ${formatPercent(notification.photosPercent)} del plan gratis.`,
        href: hrefs.cloud,
      };
    case "concierge-pending":
      return {
        title: `Reemplazo en conserjería: ${notification.name}`,
        body: "Se registró en la caseta y ya está trabajando. Apruébalo o recházalo.",
        href: hrefs.concierges,
      };
    case "pet-lost":
      // * Ya no está perdida: el vecino ya no ve la ficha, así que el aviso no enlaza a ella.
      return {
        title: `Se perdió ${notification.name}`,
        body: join(
          petOf(notification),
          notification.resolved === "found"
            ? "Ya apareció"
            : notification.resolved === "inactive"
              ? "Ya no está perdida"
              : "Toca para ver su foto y a quién avisar",
        ),
        href: notification.resolved ? null : hrefs.pet(notification.petId),
      };
    case "pet-found":
      return {
        title: `Apareció ${notification.name}`,
        body: join(petOf(notification), "Ya está de vuelta"),
        href: null,
      };
  }
}

/** "Perro de la Casa 4". */
const petOf = (pet: { species: PetSpecies; unitLabel: string | null }) =>
  [petSpeciesLabels[pet.species], pet.unitLabel].filter(Boolean).join(" de la ");

const formatPercent = (value: number) => `${value.toLocaleString("es-CL", { maximumFractionDigits: 1 })} %`;

/** Filtro de la página (?estado=…): todas, las no leídas o las leídas. */
export type NotificationFilter = "all" | "unread" | "read";

export const notificationFilters: { value: NotificationFilter; label: string; param: string | null }[] = [
  { value: "all", label: "Todas", param: null },
  { value: "unread", label: "No leídas", param: "no-leidas" },
  { value: "read", label: "Leídas", param: "leidas" },
];

export function parseNotificationFilter(param: string | string[] | undefined): NotificationFilter {
  return notificationFilters.find((filter) => filter.param !== null && filter.param === param)?.value ?? "all";
}

export function filterNotifications(notifications: AppNotification[], filter: NotificationFilter): AppNotification[] {
  if (filter === "unread") return notifications.filter((notification) => !notification.readAt);
  if (filter === "read") return notifications.filter((notification) => notification.readAt);
  return notifications;
}

/** Lo que muestra el globo de la campana: hasta 9, y "9+" desde ahí. Sin no leídas, nada. */
export function unreadBadge(count: number): string | null {
  if (count <= 0) return null;
  return count > 9 ? "9+" : String(count);
}

/** Nombre accesible de la campana: "Notificaciones, 3 sin leer". */
export function bellLabel(count: number): string {
  if (count <= 0) return "Notificaciones";
  return `Notificaciones, ${count} sin leer`;
}

/**
 * * Lee lo que guarda la base (jsonb) como una notificación de la app. Un tipo que la app no conoce (una
 * * versión nueva de la base con la app anterior) se descarta en vez de romper la página.
 */
export function parseNotification(row: {
  id: string;
  kind: string;
  data: unknown;
  created_at: string;
  read_at: string | null;
}): AppNotification | null {
  if (!knownKinds.has(row.kind) || typeof row.data !== "object" || row.data === null) return null;
  return {
    ...(row.data as Record<string, unknown>),
    kind: row.kind,
    id: row.id,
    createdAt: row.created_at,
    readAt: row.read_at,
  } as AppNotification;
}

const knownKinds = new Set<string>([
  "maintenance-status",
  "maintenance-reply",
  "maintenance-urgent",
  "frequent-requested",
  "frequent-plate-requested",
  "frequent-removed",
  "frequent-plate-removed",
  "frequent-reviewed",
  "reservation-cancelled",
  "secure-login-reset",
  "contact-change",
  "wall-post",
  "cloud-usage",
  "concierge-pending",
  "pet-lost",
  "pet-found",
] satisfies NotificationData["kind"][]);
