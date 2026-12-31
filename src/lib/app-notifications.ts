import { announcementKindLabels, resolvedLabel } from "@/lib/announcements";
import { statusLabels } from "@/lib/maintenance";
import { closeReasonLabels, packagesLabel } from "@/lib/parcels";
import { petNoticeText } from "@/lib/pet-notices";
import { petRemovalReasons } from "@/lib/pet-removals";
import { petReminderText, petReportReviewText, petReportTitle } from "@/lib/pet-reports";
import { petSpeciesLabels } from "@/lib/pets";
import { secureLoginText } from "@/lib/residents";
import { reasonLine } from "@/lib/downtime";
import { shortName } from "@/lib/wall";
import type { AppNotification, NotificationData, ParcelNoticeData, PetSpecies } from "@/types/content";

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
  courierLabel: (courier: string, other: string | null) => string;
  /** "10/12/2026". */
  dateLabel: (iso: string) => string;
  /** "lunes, 14 de diciembre", desde "AAAA-MM-DD". */
  dayLabel: (date: string) => string;
  /** Lo que el comité puede hacer hoy, si la persona es responsable (ej: "gestionar solicitudes"). */
  committeeCan: string[];
  hrefs: {
    maintenance: (requestId: string) => string;
    wallPost: (postId: string) => string;
    pet: (petId: string) => string;
    pets: string;
    parcel: (parcelId: string) => string;
    announcement: (announcementId: string) => string;
    logbook: (entryId: string) => string;
    frequentReview: string;
    frequentVisitors: string;
    visitors: string;
    parking: string;
    parkingOccupancy: string;
    profile: string;
    cloud: string;
    concierges: string;
    certificates: string;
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

/** "el lunes, 14 de diciembre" o "del lunes, 14 de diciembre al domingo, 27 de diciembre". */
function permitDays({ startsOn, endsOn }: { startsOn: string; endsOn: string }, context: NotificationContext): string {
  const { dayLabel } = context;
  return startsOn === endsOn ? `el ${dayLabel(startsOn)}` : `del ${dayLabel(startsOn)} al ${dayLabel(endsOn)}`;
}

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
    case "frequent-arrived":
      return {
        title: `Llegó ${notification.visitorName}`,
        body: `Visita frecuente de la ${notification.unitLabel}. La conserjería registró su ingreso.`,
        href: hrefs.visitors,
      };
    case "pass-arrived":
      return {
        title: `Llegó ${notification.visitorName}`,
        body: `La autorizaste para la ${notification.unitLabel} sin que te llamen. La conserjería registró su ingreso.`,
        href: hrefs.visitors,
      };
    case "contractor-authorized":
      return {
        title: `${notification.unitLabel} autorizó a una empresa`,
        body: `${notification.company}, a cargo de ${notification.visitorName}. Viene el ${context.dayLabel(notification.visitOn)}.`,
        href: hrefs.visitors,
      };
    case "work-permit-requested":
      return {
        title: `${notification.unitLabel} registró un permiso por obra`,
        body: `${context.spotLabel(notification.spotId)}, ${permitDays(notification, context)}. Declaró que autorizaste la obra y el estacionamiento; si no es así, anúlalo.`,
        href: hrefs.parkingOccupancy,
      };
    case "work-permit-granted":
      return {
        title: "La administración te dio un permiso por obra",
        body: `${context.spotLabel(notification.spotId)}, ${permitDays(notification, context)}.`,
        href: hrefs.parking,
      };
    case "work-permit-extended":
      return {
        title: "Se extendió tu permiso por obra",
        body: `${context.spotLabel(notification.spotId)}, hasta el ${context.dayLabel(notification.endsOn)}.`,
        href: hrefs.parking,
      };
    case "work-permit-cancelled":
      return {
        title: "Se anuló tu permiso por obra",
        body: join(
          `Retira tu vehículo del ${context.spotLabel(notification.spotId)}`,
          `Motivo: ${notification.reason}`,
        ),
        href: hrefs.parking,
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
        title: "El almacenamiento pasó el 80 %",
        body: `Base de datos: ${formatPercent(notification.databasePercent)} · Fotos: ${formatPercent(notification.photosPercent)} del plan gratis.`,
        href: hrefs.cloud,
      };
    case "concierge-pending":
      return {
        title: `Reemplazo en conserjería: ${notification.name}`,
        body: "Se registró en la caseta y ya está trabajando. Apruébalo o recházalo.",
        href: hrefs.concierges,
      };
    case "committee-responsible":
      return {
        title: "Eres responsable del comité",
        body:
          context.committeeCan.length > 0
            ? `Ahora puedes ${new Intl.ListFormat("es", { type: "conjunction" }).format(context.committeeCan)}.`
            : "La administración decide qué puedes hacer en la app.",
        href: null,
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
    case "pet-notice": {
      const { title, body } = petNoticeText(notification);
      return {
        title,
        body: join(body, notification.resolved && "Este aviso ya se cerró"),
        href: hrefs.pet(notification.petId),
      };
    }
    case "pet-report":
      return {
        title: `Un residente avisó: ${petReportTitle({
          kind: notification.reportKind,
          species: notification.species,
        }).toLowerCase()}`,
        body: join(notification.place),
        href: hrefs.pets,
      };
    case "pet-report-reviewed":
      return { title: "Gracias por avisar", body: join(petReportReviewText[notification.outcome]), href: null };
    case "pet-reminder":
      return { ...petReminderText(notification.species), href: null };
    case "pet-managed":
      return {
        title: notification.registered
          ? `La administración registró a ${notification.name} en tu casa`
          : `La baja de ${notification.name} la autoriza la administración`,
        body: notification.registered
          ? "Revisa su ficha y corrige lo que falte. Si no corresponde, pide la baja desde ahí."
          : "Si ya no vive contigo, pide la baja desde su ficha.",
        href: hrefs.pet(notification.petId),
      };
    case "pet-removal-requested":
      return {
        title: `Piden la baja de ${notification.name}`,
        body: join(notification.unitLabel, petRemovalReasons[notification.reason]),
        href: hrefs.pet(notification.petId),
      };
    case "pet-removal-reviewed":
      return {
        title: notification.approved
          ? `${notification.name} salió del censo`
          : `La administración no autorizó la baja de ${notification.name}`,
        body: notification.approved ? "La administración autorizó la baja." : (notification.reply ?? ""),
        href: notification.approved ? null : hrefs.pet(notification.petId),
      };
    case "pet-notice-reply":
      return {
        title:
          notification.answer === "on-way"
            ? `${notification.by ?? "Alguien de la casa"} va por ${notification.name}`
            : notification.answer === "not-ours"
              ? `Dicen que ${notification.name} no es la mascota del aviso`
              : `Respondieron el aviso de ${notification.name}`,
        body: join(
          notification.unitLabel,
          notification.answer === "not-ours" ? "Revisa sus fotos: el aviso se cerró" : null,
          notification.answer === "resolved" ? "El aviso se cerró" : null,
        ),
        href: hrefs.pet(notification.petId),
      };
    case "parcel-arrived":
    case "parcel-reminder":
      // * Se corrigió el destinatario: quien recibió este aviso ya no ve la encomienda, así que no enlaza a ella.
      if (notification.resolved)
        return {
          title: "Esta encomienda no era para ti",
          body: "La conserjería corrigió el destinatario.",
          href: null,
        };
      return {
        title:
          notification.kind === "parcel-reminder"
            ? `${parcelOf(notification, "Tu", "La")} sigue en la conserjería`
            : notification.recipientName
              ? `Llegó una ${nounOf(notification)} a nombre de ${notification.recipientName}`
              : `Llegó una ${nounOf(notification)} para ti`,
        body: join(
          packagesOf(notification, context),
          notification.kind === "parcel-reminder" && `Llegó el ${context.dateLabel(notification.receivedAt)}`,
          notification.letter
            ? "Puede tener plazos: retírala pronto"
            : notification.refrigerated
              ? "Es refrigerada: retírala pronto"
              : "Retírala en la conserjería",
        ),
        href: hrefs.parcel(notification.parcelId),
      };
    case "parcel-picked-up":
      return {
        title: `${notification.pickedUpBy} retiró ${parcelOf(notification, "tu", "la")}`,
        body: join(packagesOf(notification, context)),
        href: hrefs.parcel(notification.parcelId),
      };
    case "parcel-closed":
      return {
        title: `${parcelOf(notification, "Tu", "La")} se cerró sin entregar`,
        body: join(packagesOf(notification, context), notification.note ?? closeReasonLabels[notification.reason]),
        href: hrefs.parcel(notification.parcelId),
      };
    case "parcel-not-mine":
      return {
        title: `Revisa una encomienda de ${notification.unitLabel}`,
        body: join(`${shortName(notification.recipientName)} dice que no es suya`, "Corrige la casa o el destinatario"),
        href: hrefs.parcel(notification.parcelId),
      };
    case "parcel-refused":
      return {
        title: `La conserjería no recibió ${parcelOf(notification, "tu", "la")}`,
        body: join(packagesOf(notification, context), notification.note, "Como lo pediste"),
        href: hrefs.parcel(notification.parcelId),
      };
    case "parcel-unclaimed":
      return {
        title: `${notification.letter ? "Carta certificada" : "Encomienda"} sin retirar hace ${notification.days} ${notification.days === 1 ? "día" : "días"}`,
        body: join(
          `Es para ${shortName(notification.recipientName)}, ${notification.unitLabel}`,
          "Sigue en la conserjería",
        ),
        href: hrefs.parcel(notification.parcelId),
      };
    case "announcement":
    case "announcement-alert":
      return {
        title: notification.title,
        body: join(
          announcementKindLabels[notification.type],
          notification.resolved && resolvedLabel(notification.type),
        ),
        // * Lo perdido que ya apareció deja de verse para los vecinos (puede tener datos de alguien).
        href:
          notification.resolved && notification.type === "lost_found"
            ? null
            : hrefs.announcement(notification.announcementId),
      };
    case "logbook-complaint":
      return {
        title: `Reclamo en la caseta: ${notification.activity}`,
        body: join(notification.unitLabel, "Quedó en el libro de novedades"),
        href: hrefs.logbook(notification.entryId),
      };
    case "downtime-scheduled":
    case "downtime-reminder": {
      // * "Mañana, 22:00 – 23:00" → "mañana, 22:00 – 23:00": va dentro de una frase.
      const range = context.rangeLabel(notification.startsAt, notification.endsAt);
      return {
        title:
          notification.kind === "downtime-reminder" ? "Recordatorio: mantención programada" : "Mantención programada",
        body: join(
          `Sin servicio ${range.charAt(0).toLowerCase()}${range.slice(1)}`,
          notification.reason && reasonLine(notification.reason),
        ),
        href: null,
      };
    }
    case "certificate-issued":
      return {
        title: `Certificado de residencia emitido: folio ${notification.folio}`,
        body: join(notification.unitLabel, "Lo descargó en PDF desde la app"),
        href: hrefs.certificates,
      };
  }
}

/** "Perro de la Casa 4". */
const petOf = (pet: { species: PetSpecies; unitLabel: string | null }) =>
  [petSpeciesLabels[pet.species], pet.unitLabel].filter(Boolean).join(" de la ");

const nounOf = (parcel: ParcelNoticeData) => (parcel.letter ? "carta certificada" : "encomienda");

/** "Tu encomienda" o, si el nombre no es de la casa, "La encomienda de Rosa Soto". */
const parcelOf = (parcel: ParcelNoticeData, own: "Tu" | "tu", others: "La" | "la") =>
  parcel.recipientName ? `${others} ${nounOf(parcel)} de ${parcel.recipientName}` : `${own} ${nounOf(parcel)}`;

const packagesOf = (parcel: ParcelNoticeData, context: NotificationContext) =>
  packagesLabel(parcel.packages, context.courierLabel(parcel.courier, parcel.courierOther), parcel.letter);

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

/** ! Un `Record` con cada tipo: si falta uno, no compila (antes los avisos quedaban fuera de la campana). */
const kindRegistry: Record<NotificationData["kind"], true> = {
  "maintenance-status": true,
  "maintenance-reply": true,
  "maintenance-urgent": true,
  "frequent-requested": true,
  "frequent-plate-requested": true,
  "frequent-removed": true,
  "frequent-plate-removed": true,
  "frequent-reviewed": true,
  "frequent-arrived": true,
  "pass-arrived": true,
  "contractor-authorized": true,
  "work-permit-requested": true,
  "work-permit-granted": true,
  "work-permit-extended": true,
  "work-permit-cancelled": true,
  "reservation-cancelled": true,
  "secure-login-reset": true,
  "contact-change": true,
  "wall-post": true,
  "cloud-usage": true,
  "concierge-pending": true,
  "committee-responsible": true,
  "pet-lost": true,
  "pet-found": true,
  "pet-notice": true,
  "pet-notice-reply": true,
  "pet-report": true,
  "pet-report-reviewed": true,
  "pet-reminder": true,
  "pet-managed": true,
  "pet-removal-requested": true,
  "pet-removal-reviewed": true,
  "parcel-arrived": true,
  "parcel-reminder": true,
  "parcel-picked-up": true,
  "parcel-closed": true,
  "parcel-not-mine": true,
  "parcel-refused": true,
  "parcel-unclaimed": true,
  "logbook-complaint": true,
  announcement: true,
  "announcement-alert": true,
  "downtime-scheduled": true,
  "downtime-reminder": true,
  "certificate-issued": true,
};
const knownKinds = new Set<string>(Object.keys(kindRegistry));
