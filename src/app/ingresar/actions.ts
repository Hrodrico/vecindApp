"use server";

import { redirect } from "next/navigation";
import {
  finishPasskeySignIn,
  requestLoginCode,
  signOut,
  startPasskeySignIn,
  verifyLoginCode,
  verifyTotp,
} from "@/lib/auth";
import { normalizeEmail } from "@/lib/contact";
import { demoMode } from "@/lib/demo-mode";
import {
  getConciergeRoster,
  getConciergeShift,
  getLoginPasskeyEnabled,
  readConciergePrivacyNotice,
  readPrivacyNotice,
} from "@/lib/data";
import { PRIVACY_ACKNOWLEDGE_FIELD, PRIVACY_NOTICE_VERSION } from "@/lib/privacy";
import { LOGIN_PATH, getSessionForPrivacyNotice, pathAfterSignIn } from "@/lib/session";
import { isCredentialJSON, type SignInChallengeResult } from "@/lib/webauthn";
import { afterPrivacyNotice } from "../(app)/turno/next";
import type { ActionResult } from "@/components/ui/action-result";
import type { LoginFormState } from "@/components/auth/LoginForm";

/** Pide el código al correo o lo verifica, según el botón que se usó (`intent`). */
export async function loginAction(state: LoginFormState, formData: FormData): Promise<LoginFormState> {
  // * En modo demo no hay login: se entra directo.
  if (demoMode) redirect("/");

  const intent = String(formData.get("intent") ?? "");
  if (intent === "reset") return { step: "email", email: state.email };

  const email = normalizeEmail(String(formData.get("email") ?? ""));
  if (!email) return { step: "email", error: "Escribe un correo válido." };

  if (intent === "verify") {
    const result = await verifyLoginCode(email, String(formData.get("code") ?? "").trim());
    if (!result.ok) return { step: "code", email, error: result.message };
    redirect(await pathAfterSignIn());
  }

  const result = await requestLoginCode(email);
  if (!result.ok) return { step: state.step, email, error: result.message };
  return {
    step: "code",
    email,
    notice: state.step === "code" ? "Te enviamos un código nuevo." : undefined,
  };
}

/** Passkey, paso 1: el desafío para el navegador (solo si el condominio la encendió). */
export async function startPasskeySignInAction(): Promise<SignInChallengeResult> {
  if (demoMode || !(await getLoginPasskeyEnabled()))
    return { ok: false, message: "El ingreso con passkey no está disponible." };
  return startPasskeySignIn();
}

/** Passkey, paso 2: verifica la huella o Face ID y entra (la passkey basta: no pide la app de códigos). */
export async function finishPasskeySignInAction(challengeId: string, credential: unknown): Promise<{ error?: string }> {
  if (demoMode) redirect("/");
  if (typeof challengeId !== "string" || !isCredentialJSON(credential))
    return { error: "No pudimos leer la passkey. Inténtalo de nuevo." };
  const result = await finishPasskeySignIn(challengeId, credential);
  if (!result.ok) return { error: result.message };
  redirect(await pathAfterSignIn());
}

/** Código de la app de códigos, después del código del correo. */
export async function secondFactorAction(_state: ActionResult, formData: FormData): Promise<ActionResult> {
  if (demoMode) redirect("/");
  const result = await verifyTotp(String(formData.get("code") ?? "").trim());
  if (!result.ok) return { status: "error", message: result.message };
  redirect(await pathAfterSignIn());
}

/** Salir del paso del código de la app (ej: entró con otro correo por error). */
export async function cancelSecondFactorAction(): Promise<void> {
  await signOut();
  redirect(LOGIN_PATH);
}

/** "Entendido": con la casilla marcada, deja constancia de que la persona leyó el aviso vigente y entra a la app. */
export async function readPrivacyNoticeAction(_state: ActionResult, formData: FormData): Promise<ActionResult> {
  const { resident } = await getSessionForPrivacyNotice();
  if (formData.get(PRIVACY_ACKNOWLEDGE_FIELD) !== "on") {
    return { status: "error", message: "Marca la casilla para declarar que leíste el aviso." };
  }
  // * La caseta: la constancia es del conserje de turno, no de la cuenta compartida.
  if (resident.role === "concierge") {
    const shift = await getConciergeShift();
    // * Se cerró mientras lo leía: el inicio lo lleva a identificarse.
    if (!shift) redirect("/");
    const read = await readConciergePrivacyNotice(PRIVACY_NOTICE_VERSION);
    if (!read.ok) return { status: "error", message: read.message };
    const entry = (await getConciergeRoster()).find((item) => item.id === shift.conciergeId);
    redirect(await afterPrivacyNotice(entry?.hasPasskey ?? false));
  }
  const result = await readPrivacyNotice(resident.id, PRIVACY_NOTICE_VERSION);
  if (!result.ok) return { status: "error", message: result.message };
  redirect("/");
}
