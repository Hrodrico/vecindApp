"use server";

import { refresh, revalidatePath } from "next/cache";
import {
  confirmTotpEnrollment,
  deletePasskey,
  finishPasskeyRegistration,
  listPasskeys,
  removeTotp,
  startPasskeyRegistration,
  startTotpEnrollment,
  verifyTotp,
} from "@/lib/auth";
import { getEnabledFeatures } from "@/lib/data";
import { demoMode } from "@/lib/demo-mode";
import { PROFILE_HREF } from "@/lib/navigation";
import { canUsePasskey, canUseTotp } from "@/lib/roles";
import { getSession } from "@/lib/session";
import { isCredentialJSON, type RegistrationChallengeResult } from "@/lib/webauthn";
import type { ActionResult } from "@/components/ui/action-result";
import type { TotpSetup } from "@/components/security/TotpManager";

/**
 * * Seguridad del ingreso en Mi Perfil: cada uno maneja sus passkeys y su app de códigos. Supabase Auth
 * * trabaja con la sesión de quien llama: nadie toca las de otro (eso es "Restablecer ingreso seguro").
 */

const unavailable = "Esta opción no está disponible.";

/** La sesión, si la opción está encendida (y, la app de códigos, si su perfil la usa). */
async function allowed(option: "passkey" | "totp"): Promise<boolean> {
  if (demoMode) return false;
  const [{ resident }, features] = await Promise.all([getSession(), getEnabledFeatures()]);
  return option === "passkey"
    ? features.loginPasskey && canUsePasskey(resident.role)
    : features.loginTotp && canUseTotp(resident.role);
}

function changed() {
  revalidatePath(PROFILE_HREF);
  refresh();
}

export async function startPasskeyRegistrationAction(): Promise<RegistrationChallengeResult> {
  if (!(await allowed("passkey"))) return { ok: false, message: unavailable };
  return startPasskeyRegistration();
}

export async function finishPasskeyRegistrationAction(
  challengeId: string,
  credential: unknown,
): Promise<{ error?: string; id?: string }> {
  if (!(await allowed("passkey"))) return { error: unavailable };
  if (typeof challengeId !== "string" || !isCredentialJSON(credential))
    return { error: "No pudimos leer la passkey. Inténtalo de nuevo." };
  const result = await finishPasskeyRegistration(challengeId, credential);
  if (!result.ok) return { error: result.message };
  changed();
  return { id: result.id };
}

export async function deletePasskeyAction(_state: ActionResult, formData: FormData): Promise<ActionResult> {
  // * Quitar una passkey sirve aunque la opción se haya apagado (ej: dejar de usar un dispositivo).
  if (demoMode) return { status: "error", message: unavailable };
  await getSession();
  const id = String(formData.get("id") ?? "");
  if (!(await listPasskeys()).some((passkey) => passkey.id === id))
    return { status: "error", message: "Esa passkey ya no existe. Recarga la página." };
  const result = await deletePasskey(id);
  if (!result.ok) return { status: "error", message: result.message };
  changed();
  return { status: "success", message: "Passkey quitada" };
}

/** Con la app de códigos activa, confirma su código para poder agregar o quitar passkeys (ver passkeysNeedTotp). */
export async function confirmTotpForPasskeysAction(_state: ActionResult, formData: FormData): Promise<ActionResult> {
  if (demoMode) return { status: "error", message: unavailable };
  await getSession();
  const result = await verifyTotp(String(formData.get("code") ?? "").trim());
  if (!result.ok) return { status: "error", message: result.message };
  changed();
  return { status: "success", message: "Código confirmado" };
}

export async function startTotpAction(): Promise<TotpSetup> {
  if (!(await allowed("totp"))) return { ok: false, message: unavailable };
  return startTotpEnrollment();
}

export async function confirmTotpAction(_state: ActionResult, formData: FormData): Promise<ActionResult> {
  if (!(await allowed("totp"))) return { status: "error", message: unavailable };
  const result = await confirmTotpEnrollment(
    String(formData.get("factorId") ?? ""),
    String(formData.get("code") ?? "").trim(),
  );
  if (!result.ok) return { status: "error", message: result.message };
  changed();
  return { status: "success", message: "App de códigos activada" };
}

export async function disableTotpAction(_state: ActionResult, formData: FormData): Promise<ActionResult> {
  if (demoMode) return { status: "error", message: unavailable };
  await getSession();
  const result = await removeTotp(String(formData.get("code") ?? "").trim());
  if (!result.ok) return { status: "error", message: result.message };
  changed();
  return { status: "success", message: "App de códigos desactivada" };
}
