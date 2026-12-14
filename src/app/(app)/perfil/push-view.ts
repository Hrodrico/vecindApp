import { cookies } from "next/headers";
import { getEnabledFeatures, getEnabledModules, hasPushDevice } from "@/lib/data";
import { PUSH_DEVICE_COOKIE } from "@/lib/push";
import { pushKeys } from "@/lib/push-env";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";
import type { PushDeviceProps } from "@/components/push/PushDeviceManager";
import { disablePushAction, enablePushAction } from "./push-actions";

/** Lo que necesitan Mi Perfil y la invitación del inicio; null si los avisos están apagados o sin configurar. */
export async function pushDeviceProps(): Promise<PushDeviceProps | null> {
  const keys = pushKeys();
  if (!keys) return null;
  const [{ resident, unit }, modules, features] = await Promise.all([
    getSession(),
    getEnabledModules(),
    getEnabledFeatures(),
  ]);
  if (!features.pushNotices) return null;
  // * Lo que recibe cada perfil: la vivienda, lo suyo; la conserjería y la administración, las encomiendas por revisar.
  const occasions = [
    modules.parcels && unit && "llega una encomienda para ti",
    modules.parcels && !unit && can(resident.role, "parcels:manage") && "hay que revisar una encomienda",
    features.visitorsFrequent && unit && "llega una visita frecuente",
    modules.pets && "se pierde una mascota",
  ].filter((occasion) => typeof occasion === "string");
  if (!occasions.length) return null;
  const list = new Intl.ListFormat("es", { type: "disjunction" }).format(occasions);
  const id = (await cookies()).get(PUSH_DEVICE_COOKIE)?.value;
  return {
    description: `Te avisamos, aunque la app esté cerrada, cuando ${list}.`,
    publicKey: keys.publicKey,
    enabled: id ? await hasPushDevice(id) : false,
    enableAction: enablePushAction,
    disableAction: disablePushAction,
  };
}
