"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { markAllNotificationsRead, markNotificationRead } from "@/lib/data";
import { notificationView } from "@/lib/app-notifications";
import { getSession } from "@/lib/session";
import type { ActionResult } from "@/components/ui/action-result";
import { notificationContext } from "./view";

/**
 * Abre una notificación: la marca como leída y lleva a lo que avisa. Si no lleva a ningún lado (ej: un cambio de
 * contacto para conserjería), solo queda leída. Cada persona marca solo las suyas (RLS en la base).
 */
export async function openNotificationAction(formData: FormData): Promise<void> {
  const { resident } = await getSession();
  const notification = await markNotificationRead(String(formData.get("id") ?? ""), resident.id);
  // * La campana del header (en el layout) baja su número.
  refresh();
  if (!notification) return;
  const { href } = notificationView(notification, notificationContext(resident.role, new Date()));
  if (href) redirect(href);
}

export async function markAllNotificationsReadAction(): Promise<ActionResult> {
  const { resident } = await getSession();
  const count = await markAllNotificationsRead(resident.id);
  refresh();
  if (count === 0) return { status: "success", message: "No tenías notificaciones sin leer" };
  return {
    status: "success",
    message: count === 1 ? "1 notificación marcada como leída" : `${count} notificaciones marcadas como leídas`,
  };
}
