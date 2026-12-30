import { boothText, type BoothTerm } from "@/lib/booth-terms";
import type { NotificationKind } from "@/types/content";

/**
 * * Avisos al celular (push): copias cortas de algunas notificaciones de la campana. La pantalla bloqueada la puede
 * * leer otra persona, así que el texto nunca dice qué llegó, de quién ni a nombre de quién: eso se ve al abrir.
 */

/** Los que llegan al celular (la misma lista de is_push_kind() en la base). */
export type PushKind = Extract<
  NotificationKind,
  | `parcel-${string}`
  | "pet-lost"
  | "pet-found"
  | "pet-notice"
  | "pet-notice-reply"
  | "pet-report"
  | "frequent-arrived"
  | "pass-arrived"
  | "announcement-alert"
  | "downtime-reminder"
>;

export type PushText = { title: string; body: string };

const OPEN = "Ábrelo para ver el detalle";

/** `letter`: carta certificada. `named`: a nombre de alguien que no es de la casa (el aviso va a los titulares). */
const texts: Record<PushKind, (notice: { letter: boolean; named: boolean }) => PushText> = {
  "parcel-arrived": ({ letter, named }) => ({
    title: `Llegó ${letter ? "correspondencia" : "una encomienda"} ${named ? "a tu casa" : "para ti"}`,
    body: OPEN,
  }),
  "parcel-reminder": ({ letter }) => ({
    title: `Tienes ${letter ? "correspondencia" : "una encomienda"} por retirar`,
    body: OPEN,
  }),
  "parcel-picked-up": ({ letter }) => ({
    title: `Retiraron tu ${letter ? "correspondencia" : "encomienda"}`,
    body: "Ábrelo para ver quién y cuándo",
  }),
  "parcel-closed": ({ letter }) => ({
    title: `Tu ${letter ? "correspondencia" : "encomienda"} se cerró sin entregar`,
    body: "Ábrelo para ver el motivo",
  }),
  "parcel-refused": ({ letter }) => ({
    title: `La conserjería no recibió tu ${letter ? "correspondencia" : "encomienda"}`,
    body: OPEN,
  }),
  "parcel-not-mine": () => ({ title: "Revisa el destinatario de una encomienda", body: OPEN }),
  "parcel-unclaimed": ({ letter }) => ({
    title: `Hay ${letter ? "una carta" : "una encomienda"} sin retirar hace días`,
    body: OPEN,
  }),
  "pet-lost": () => ({ title: "Se perdió una mascota", body: "Ábrelo para ver su foto y a quién avisar" }),
  "pet-found": () => ({ title: "Apareció la mascota perdida", body: OPEN }),
  "pet-notice": () => ({ title: "Aviso sobre tu mascota", body: OPEN }),
  "pet-notice-reply": () => ({ title: "Respondieron por una mascota", body: OPEN }),
  "pet-report": () => ({ title: "Un residente avisó de una mascota", body: OPEN }),
  "frequent-arrived": () => ({ title: "Llegó una visita frecuente", body: "Ábrelo para ver quién es" }),
  "pass-arrived": () => ({ title: "Llegó una visita que autorizaste", body: "Ábrelo para ver quién es" }),
  "announcement-alert": () => ({ title: "Aviso del condominio", body: OPEN }),
  "downtime-reminder": () => ({ title: "Mantención programada", body: "Ábrelo para ver el horario" }),
};

export const pushKinds = Object.keys(texts) as PushKind[];

/** Texto del aviso; null si ese tipo no llega al celular. */
export function pushText(kind: string, notice: { letter: boolean; named: boolean }, term: BoothTerm): PushText | null {
  if (!Object.hasOwn(texts, kind)) return null;
  const { title, body } = texts[kind as PushKind](notice);
  return { title: boothText(title, term), body };
}

/**
 * ! La dirección del dispositivo la entrega el navegador, pero llega desde el cliente y el servidor le hace una
 * ! petición: solo se aceptan los servicios de avisos conocidos, nunca una dirección cualquiera (SSRF).
 */
const pushHosts = [
  "fcm.googleapis.com",
  "jmt17.google.com",
  "updates.push.services.mozilla.com",
  ".push.apple.com",
  ".notify.windows.com",
];

export function isPushEndpoint(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return (
    url.protocol === "https:" &&
    url.port === "" &&
    !url.username &&
    !url.password &&
    pushHosts.some((host) => (host.startsWith(".") ? url.hostname.endsWith(host) : url.hostname === host))
  );
}

/** Lo que entrega el navegador al activar los avisos (PushSubscription.toJSON()). */
export type PushDevice = { endpoint: string; p256dh: string; auth: string };

const base64url = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.length <= max && /^[\w-]+=*$/.test(value);

/** Valida lo que llega del navegador; null si no es un dispositivo válido. */
export function parsePushDevice(value: unknown): PushDevice | null {
  if (typeof value !== "object" || value === null) return null;
  const { endpoint, keys } = value as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (typeof endpoint !== "string" || endpoint.length > 1000 || !isPushEndpoint(endpoint)) return null;
  if (!base64url(keys?.p256dh, 200) || !base64url(keys?.auth, 100)) return null;
  return { endpoint, p256dh: keys.p256dh, auth: keys.auth };
}

/** Lo que recibe el service worker (public/sw.js). */
export type PushPayload = PushText & { id: string; url: string; badge?: string };

/** Al tocar el aviso: marca la notificación como leída y lleva a lo que avisa. */
export const openNotificationHref = (id: string) => `/notificaciones/abrir/${id}`;

/** Cookie con el dispositivo donde esta persona activó los avisos: al cerrar sesión, deja de recibirlos ahí. */
export const PUSH_DEVICE_COOKIE = "push_device";
