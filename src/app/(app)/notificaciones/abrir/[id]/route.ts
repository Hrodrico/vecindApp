import { redirect } from "next/navigation";
import { markNotificationRead } from "@/lib/data";
import { NOTIFICATIONS_HREF, notificationView } from "@/lib/app-notifications";
import { getSession } from "@/lib/session";
import { notificationContext } from "../../view";

/**
 * Al tocar un aviso en el celular (public/sw.js): como openNotificationAction, la marca leída y lleva a lo que avisa.
 * Cada persona abre solo las suyas; una ajena o que ya no existe lleva a la lista.
 */
export async function GET(_request: Request, { params }: RouteContext<"/notificaciones/abrir/[id]">) {
  const { id } = await params;
  const { resident } = await getSession();
  const notification = /^[\w-]{1,64}$/.test(id) ? await markNotificationRead(id, resident.id) : null;
  const href = notification && notificationView(notification, notificationContext(resident.role, new Date())).href;
  redirect(href ?? NOTIFICATIONS_HREF);
}
