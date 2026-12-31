import type { AuthFailure, PasskeyItem } from "@/lib/auth-types";
import { provider } from "@/lib/provider";
import { site } from "@/lib/site";
import type { CredentialJSON, RegistrationChallengeResult, SignInChallengeResult } from "@/lib/webauthn";

/**
 * Ingreso con código de 6 dígitos al correo, sin contraseñas: validaciones y mensajes para la persona. Las cuentas y
 * la sesión las lleva el proveedor (`AuthProvider`).
 */

export type { PasskeyItem };
export type AuthResult = { ok: true } | { ok: false; message: string };

const { auth } = provider;

function codeMessage({ reason, message }: AuthFailure, fallback: string): string {
  if (reason === "rate-limited") return "Pediste varios códigos seguidos. Espera un minuto antes de pedir otro.";
  if (reason === "expired") return "El código no es válido o ya venció. Pide uno nuevo.";
  if (reason === "not-allowed")
    return message ?? "Este correo no está habilitado. Pide a la administración que lo agregue.";
  return fallback;
}

export async function requestLoginCode(email: string): Promise<AuthResult> {
  const result = await auth.requestCode(email, site.name);
  return result.ok
    ? result
    : { ok: false, message: codeMessage(result, "No pudimos enviar el código. Inténtalo de nuevo.") };
}

export async function verifyLoginCode(email: string, code: string): Promise<AuthResult> {
  if (!/^\d{6}$/.test(code)) return { ok: false, message: "El código tiene 6 dígitos." };
  const result = await auth.verifyCode(email, code);
  return result.ok
    ? result
    : { ok: false, message: codeMessage(result, "No pudimos verificar el código. Inténtalo de nuevo.") };
}

export async function signOut(): Promise<void> {
  await auth.signOut();
}

/**
 * * Passkey (huella o Face ID): entrar sin el código del correo. El proveedor entrega el desafío y verifica; la
 * * ceremonia la hace el navegador (ver lib/webauthn.ts). Se hace en dos pasos desde el servidor: así la
 * * sesión queda en las cookies como con el código, y el navegador no habla directo con el proveedor.
 */

const passkeyMessage = ({ reason }: AuthFailure, fallback: string) =>
  reason === "expired" ? "Pasó mucho tiempo. Inténtalo de nuevo." : fallback;

export async function startPasskeySignIn(): Promise<SignInChallengeResult> {
  const result = await auth.startPasskeySignIn();
  return result.ok ? result : { ok: false, message: "No pudimos iniciar el ingreso con passkey." };
}

export async function finishPasskeySignIn(challengeId: string, credential: CredentialJSON): Promise<AuthResult> {
  const result = await auth.finishPasskeySignIn(challengeId, credential);
  if (!result.ok)
    return {
      ok: false,
      message: passkeyMessage(
        result,
        "No reconocimos esa passkey. Entra con el código del correo y regístrala de nuevo.",
      ),
    };
  /**
   * ! La cuenta compartida de la caseta no entra con passkey (en su equipo entraría cualquiera): la base no reconoce
   * ! esa sesión (session_verified()), así que se cierra y se explica.
   */
  if ((await auth.isSessionVerified()) === false) {
    await auth.signOut();
    return { ok: false, message: "La cuenta de conserjería entra con el código del correo, no con passkey." };
  }
  return { ok: true };
}

const needsTotpCode = "Primero confirma con el código de la app.";

export async function startPasskeyRegistration(): Promise<RegistrationChallengeResult> {
  const result = await auth.startPasskeyRegistration();
  if (result.ok) return result;
  return {
    ok: false,
    message: result.reason === "needs-totp" ? needsTotpCode : "No pudimos iniciar el registro de la passkey.",
  };
}

/** Devuelve el id de la passkey nueva: el navegador lo recuerda para saber cuál es la de este dispositivo. */
export async function finishPasskeyRegistration(
  challengeId: string,
  credential: CredentialJSON,
): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const result = await auth.finishPasskeyRegistration(challengeId, credential);
  return result.ok ? result : { ok: false, message: passkeyMessage(result, "No pudimos registrar la passkey.") };
}

export function listPasskeys(): Promise<PasskeyItem[]> {
  return auth.listPasskeys();
}

export async function deletePasskey(passkeyId: string): Promise<AuthResult> {
  const result = await auth.deletePasskey(passkeyId);
  if (result.ok) return result;
  return {
    ok: false,
    message: result.reason === "needs-totp" ? needsTotpCode : "No pudimos quitar la passkey. Recarga la página.",
  };
}

/**
 * ! Con la app de códigos activa se exige una sesión verificada con ella para agregar o quitar passkeys. Quien
 * ! entró con la passkey no la tiene (la passkey basta para entrar): antes de administrarlas confirma el código
 * ! de la app.
 */
export async function passkeysNeedTotp(): Promise<boolean> {
  if ((await auth.getSessionLevel()) !== "single") return false;
  return Boolean(await auth.getTotpFactorId());
}

/**
 * * App de códigos (TOTP): segundo factor después del código del correo. Mientras no se ingresa el de la
 * * app, la base no reconoce la sesión (`session_verified()`): ni la app ni quien llame a la API ven datos.
 */

export type TotpEnrollment =
  { ok: true; factorId: string; uri: string; secret: string } | { ok: false; message: string };

const codeError = { ok: false, message: "El código tiene 6 dígitos." } as const;
const wrongCode = "El código no es correcto o ya cambió. Escribe el que muestra ahora la app.";

/** La app de códigos ya activa (verificada) de la sesión, si tiene. */
export function getTotpFactorId(): Promise<string | undefined> {
  return auth.getTotpFactorId();
}

/** Empieza a activarla: entrega el enlace del QR y la clave para la app. */
export async function startTotpEnrollment(): Promise<TotpEnrollment> {
  const result = await auth.startTotp(site.shortName);
  return result.ok ? result : { ok: false, message: "No pudimos preparar la app de códigos. Inténtalo de nuevo." };
}

/** Termina de activarla con el primer código de la app (así se sabe que quedó bien configurada). */
export async function confirmTotpEnrollment(factorId: string, code: string): Promise<AuthResult> {
  if (!/^\d{6}$/.test(code)) return codeError;
  const result = await auth.verifyTotp(factorId, code);
  return result.ok ? result : { ok: false, message: wrongCode };
}

/** Código de la app después del código del correo (o para desactivarla, que lo exige). */
export async function verifyTotp(code: string): Promise<AuthResult> {
  if (!/^\d{6}$/.test(code)) return codeError;
  const factorId = await auth.getTotpFactorId();
  if (!factorId) return { ok: false, message: "No tienes la app de códigos activa." };
  const result = await auth.verifyTotp(factorId, code);
  return result.ok ? result : { ok: false, message: wrongCode };
}

/** Desactivarla pide un código de la app: quien tomó el celular desbloqueado no la apaga solo con eso. */
export async function removeTotp(code: string): Promise<AuthResult> {
  const verified = await verifyTotp(code);
  if (!verified.ok) return verified;
  const result = await auth.removeTotp((await auth.getTotpFactorId()) ?? "");
  return result.ok ? result : { ok: false, message: "No pudimos desactivar la app de códigos." };
}

/** Hay sesión, pero falta el código de la app: la base aún no la reconoce. */
export async function secondFactorPending(): Promise<boolean> {
  if ((await auth.getSessionLevel()) === "none") return false;
  return (await auth.isSessionVerified()) === false;
}
