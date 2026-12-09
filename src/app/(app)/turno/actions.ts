"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import {
  endConciergeShift,
  getBoothTerm,
  getConciergeSettings,
  getEnabledFeatures,
  registerConciergeReplacement,
  startConciergeShift,
  type ConciergeShiftResult,
} from "@/lib/data";
import {
  CONCIERGE_LAST_COOKIE,
  CONCIERGE_SHIFT_COOKIE,
  CONCIERGE_SHIFT_SKIP_COOKIE,
  nextShiftChange,
  parseConcierge,
  pinError,
  secondsUntil,
} from "@/lib/concierges";
import { boothText } from "@/lib/booth-terms";
import { CONCIERGE_SHIFT_HREF } from "@/lib/navigation";
import { site } from "@/lib/site";
import { setFlash } from "@/lib/flash";
import { getNow, getSession } from "@/lib/session";
import type { ActionResult } from "@/components/ui/action-result";
import type { ConciergeFormState } from "@/components/concierge/types";

/**
 * * Turno de la caseta: solo la cuenta de conserjería, con el conserje de turno encendido. El turno queda en una
 * * cookie de este equipo (httpOnly) que la app envía a la base en cada petición; la base revisa que sea de esta
 * * cuenta, que siga abierto y que no haya pasado el cambio de turno.
 */

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "");

async function booth(): Promise<boolean> {
  const [{ resident }, features] = await Promise.all([getSession(), getEnabledFeatures()]);
  return resident.role === "concierge" && features.conciergeShift;
}

async function notBooth(): Promise<{ status: "error"; message: string }> {
  const message = "Solo la cuenta de conserjería, con el conserje de turno encendido.";
  return { status: "error", message: boothText(message, await getBoothTerm()) };
}

const boothCookie = (maxAge: number) =>
  ({ path: "/", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge }) as const;

/**
 * Guarda el turno en este equipo y vuelve al inicio (el header muestra quién está de turno). Con `conciergeId`,
 * recuerda quién trabajó aquí: si su turno se cierra por la hora y el relevo se atrasa, sigue con solo su PIN.
 */
async function openShift(result: ConciergeShiftResult, conciergeId?: string): Promise<ConciergeFormState> {
  if (!result.ok) return { status: "error", message: result.message };
  const jar = await cookies();
  jar.delete(CONCIERGE_SHIFT_SKIP_COOKIE);
  // * El turno termina en el próximo cambio (lo revisa la base); la cookie, a más tardar en un día.
  jar.set(CONCIERGE_SHIFT_COOKIE, result.shiftId, boothCookie(24 * 60 * 60));
  if (conciergeId) jar.set(CONCIERGE_LAST_COOKIE, conciergeId, boothCookie(24 * 60 * 60));
  else jar.delete(CONCIERGE_LAST_COOKIE);
  // * Sin el nombre: el aviso va en una cookie que lee el navegador (ver lib/flash.ts).
  await setFlash("Turno iniciado");
  redirect("/");
}

/** Elige su nombre y escribe su PIN (la primera vez, el que escribe queda como el suyo). */
export async function startShiftAction(_prev: ConciergeFormState, formData: FormData): Promise<ConciergeFormState> {
  if (!(await booth())) return notBooth();
  const conciergeId = field(formData, "conciergeId");
  const pin = field(formData, "pin");
  if (!conciergeId) return { status: "error", message: "Elige tu nombre." };
  const { pinLength } = await getConciergeSettings();
  const invalid = pinError(pin, pinLength);
  if (invalid) return { status: "error", message: invalid, fieldErrors: { pin: invalid } };
  return openShift(await startConciergeShift(conciergeId, pin), conciergeId);
}

/** Un reemplazo que no está en la lista: queda pendiente y trabaja de inmediato. */
export async function registerReplacementAction(
  _prev: ConciergeFormState,
  formData: FormData,
): Promise<ConciergeFormState> {
  if (!(await booth())) return notBooth();
  const parsed = parseConcierge({
    rut: field(formData, "rut"),
    firstName: field(formData, "firstName"),
    lastName: field(formData, "lastName"),
  });
  if (!parsed.ok) return { status: "error", message: parsed.message, fieldErrors: parsed.fieldErrors };
  const pin = field(formData, "pin");
  const { pinLength } = await getConciergeSettings();
  const invalid = pinError(pin, pinLength);
  if (invalid) return { status: "error", message: invalid, fieldErrors: { pin: invalid } };
  if (field(formData, "pinRepeat") !== pin) return { status: "error", message: "Los PIN no coinciden." };
  return openShift(await registerConciergeReplacement(parsed.input, pin));
}

/** Cierra el turno de este equipo: quien se va entrega la caseta y no queda para "Sigo yo". */
async function closeShift() {
  await endConciergeShift();
  const jar = await cookies();
  jar.delete(CONCIERGE_SHIFT_COOKIE);
  jar.delete(CONCIERGE_LAST_COOKIE);
}

/** "Cambiar de conserje": cierra el turno de este equipo para que quien llega se identifique. */
export async function endShiftAction(): Promise<ActionResult> {
  const { resident } = await getSession();
  if (resident.role !== "concierge") return notBooth();
  await closeShift();
  refresh();
  return { status: "success", message: "Turno cerrado: elige quién sigue" };
}

/** "Terminar mi turno", desde el menú de la cuenta: cierra el turno y deja la pantalla lista para el siguiente. */
export async function finishShiftAction(): Promise<void> {
  const { resident } = await getSession();
  if (resident.role !== "concierge") return;
  await closeShift();
  await setFlash("Turno terminado");
  redirect(CONCIERGE_SHIFT_HREF);
}

/**
 * * "Seguir sin identificarme": una visita no espera. Vuelve al inicio sin abrir turno y la app no lo trae de vuelta
 * * aquí hasta el próximo cambio de turno (el aviso del header sigue invitando a identificarse).
 */
export async function skipShiftAction(): Promise<void> {
  if (!(await booth())) redirect("/");
  const [now, { shiftTimes }] = await Promise.all([getNow(), getConciergeSettings()]);
  (await cookies()).set(
    CONCIERGE_SHIFT_SKIP_COOKIE,
    "1",
    boothCookie(secondsUntil(now, nextShiftChange(now, shiftTimes, site.timeZone))),
  );
  redirect("/");
}
