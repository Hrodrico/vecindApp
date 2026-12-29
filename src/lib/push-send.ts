import { sendNotification, WebPushError } from "web-push";
import { isBoothTerm, DEFAULT_BOOTH_TERM } from "@/lib/booth-terms";
import { isPushEndpoint, openNotificationHref, pushText, type PushPayload } from "@/lib/push";
import { pushKeys } from "@/lib/push-env";
import { provider } from "@/lib/provider";
import { site } from "@/lib/site";

/** Envíos a la vez: una mascota perdida avisa a todo el condominio. */
const BATCH = 50;
/** Si el celular está apagado, el aviso espera un día; después ya no sirve. */
const TTL_SECONDS = 24 * 60 * 60;

/**
 * Envía al celular las notificaciones que la base acaba de crear. Lee como tarea del sistema solo el tipo y
 * los dispositivos (sin nombres ni detalle). Un dispositivo que ya no existe se olvida.
 */
export async function sendPush(ids: string[]): Promise<{ sent: number; failed: number }> {
  const keys = pushKeys();
  if (!keys || !ids.length) return { sent: 0, failed: 0 };
  const { system } = provider;
  const deliveries = await system.getPushDeliveries(ids).catch((error: unknown) => {
    throw new Error(`No se pudieron leer los avisos al celular: ${error instanceof Error ? error.message : error}`, {
      cause: error,
    });
  });

  const vapidDetails = { subject: site.url, ...keys };
  const gone: string[] = [];
  let sent = 0;
  let failed = 0;
  for (let i = 0; i < deliveries.length; i += BATCH) {
    await Promise.all(
      deliveries.slice(i, i + BATCH).map(async (row) => {
        const term = isBoothTerm(row.boothTerm) ? row.boothTerm : DEFAULT_BOOTH_TERM;
        const text = pushText(row.kind, row, term);
        if (!text || !isPushEndpoint(row.endpoint)) return;
        const payload: PushPayload = {
          ...text,
          id: row.notificationId,
          url: openNotificationHref(row.notificationId),
          badge: site.branding.mark,
        };
        try {
          await sendNotification(
            { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
            JSON.stringify(payload),
            { vapidDetails, TTL: TTL_SECONDS, urgency: "high", timeout: 10_000 },
          );
          sent += 1;
        } catch (cause) {
          // * 404 y 410: se desinstaló la app o se quitó el permiso.
          if (cause instanceof WebPushError && (cause.statusCode === 404 || cause.statusCode === 410))
            gone.push(row.endpoint);
          else {
            failed += 1;
            // ! Sin la dirección del dispositivo ni la persona en el registro.
            console.error(
              "No se pudo enviar un aviso al celular:",
              cause instanceof WebPushError ? `código ${cause.statusCode}` : "sin respuesta",
            );
          }
        }
      }),
    );
  }
  // * Si no se pudieron olvidar, el próximo aviso lo vuelve a intentar: estos ya se enviaron.
  if (gone.length) await system.forgetPushDevices(gone).catch(() => {});
  return { sent, failed };
}
