"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { deletePushDevice, getEnabledFeatures, savePushDevice } from "@/lib/data";
import { parsePushDevice, PUSH_DEVICE_COOKIE } from "@/lib/push";
import { pushKeys } from "@/lib/push-env";
import { getSession } from "@/lib/session";
import type { ActionResult } from "@/components/ui/action-result";

/** Activa los avisos en este dispositivo para la persona de la sesión. `device`: lo que entrega el navegador. */
export async function enablePushAction(device: unknown): Promise<ActionResult> {
  const [, features] = await Promise.all([getSession(), getEnabledFeatures()]);
  if (!features.pushNotices || !pushKeys()) return { status: "error", message: "Los avisos no están disponibles." };
  const parsed = parsePushDevice(device);
  if (!parsed) return { status: "error", message: "Este navegador no permite recibir los avisos." };
  const id = await savePushDevice(parsed);
  (await cookies()).set(PUSH_DEVICE_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  refresh();
  return { status: "success", message: "Avisos activados en este dispositivo" };
}

/** Sin revisar el interruptor: dejar de recibirlos siempre se puede. */
export async function disablePushAction(): Promise<ActionResult> {
  await getSession();
  const jar = await cookies();
  const id = jar.get(PUSH_DEVICE_COOKIE)?.value;
  if (id) await deletePushDevice(id);
  jar.delete(PUSH_DEVICE_COOKIE);
  refresh();
  return { status: "success", message: "Avisos desactivados en este dispositivo" };
}
