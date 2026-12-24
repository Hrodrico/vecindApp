import { isAuthApiError, type VerifyPasskeyAuthenticationParams } from "@supabase/supabase-js";
import { site } from "@/lib/site";
import { createSupabaseClient } from "@/lib/providers/supabase/server";
import type { CredentialJSON, RegistrationChallengeResult, SignInChallengeResult } from "@/lib/webauthn";

/**
 * Ingreso con código de 6 dígitos al correo (Supabase Auth, sin contraseñas).
 * * Solo correos habilitados: el Auth Hook `hook_before_user_created` rechaza cualquier otro
 * * al crear la cuenta, y la cuenta nueva queda vinculada a su persona (tabla people).
 */

export type AuthResult = { ok: true } | { ok: false; message: string };

function authMessage(error: unknown, fallback: string): string {
  if (!isAuthApiError(error)) return fallback;
  if (error.status === 429 || error.code === "over_email_send_rate_limit") {
    return "Pediste varios códigos seguidos. Espera un minuto antes de pedir otro.";
  }
  if (error.code === "otp_expired") return "El código no es válido o ya venció. Pide uno nuevo.";
  // * El Auth Hook rechazó el correo: su mensaje ya está en español (ver migración de auth).
  if (error.status === 403 || error.code === "hook_timeout" || error.message.includes("no está habilitado")) {
    return error.message.includes("no está habilitado")
      ? error.message
      : "Este correo no está habilitado. Pide a la administración que lo agregue.";
  }
  return fallback;
}

export async function requestLoginCode(email: string): Promise<AuthResult> {
  const supabase = await createSupabaseClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      /**
       * * Nombre del condominio para el correo (`{{ .Data.community_name }}` en la plantilla). Supabase lo
       * * guarda al crear la cuenta; en las siguientes ya está. Solo es texto del correo: no da permisos.
       */
      data: { community_name: site.name },
    },
  });
  return error
    ? { ok: false, message: authMessage(error, "No pudimos enviar el código. Inténtalo de nuevo.") }
    : { ok: true };
}

export async function verifyLoginCode(email: string, code: string): Promise<AuthResult> {
  if (!/^\d{6}$/.test(code)) return { ok: false, message: "El código tiene 6 dígitos." };
  const supabase = await createSupabaseClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  return error
    ? { ok: false, message: authMessage(error, "No pudimos verificar el código. Inténtalo de nuevo.") }
    : { ok: true };
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseClient();
  await supabase.auth.signOut();
}

/**
 * * Passkey (huella o Face ID): entrar sin el código del correo. Supabase entrega el desafío y verifica; la
 * * ceremonia la hace el navegador (ver lib/webauthn.ts). Se hace en dos pasos desde el servidor: así la
 * * sesión queda en las cookies como con el código, y el navegador no habla directo con Supabase.
 */

/**
 * Credencial de una ceremonia, ya revisada con `isCredentialJSON()`: lo demás lo valida Supabase (firma,
 * desafío, origen).
 */
const asCredential = (credential: CredentialJSON) =>
  credential as unknown as VerifyPasskeyAuthenticationParams["credential"];

export type PasskeyItem = { id: string; createdAt: string; lastUsedAt?: string };

function passkeyMessage(error: unknown, fallback: string): string {
  if (isAuthApiError(error) && error.code === "webauthn_challenge_expired")
    return "Pasó mucho tiempo. Inténtalo de nuevo.";
  return fallback;
}

// * Sin extensiones: la app no las usa y sus binarios no pasan por JSON.
export async function startPasskeySignIn(): Promise<SignInChallengeResult> {
  const supabase = await createSupabaseClient();
  const { data, error } = await supabase.auth.passkey.startAuthentication();
  if (error) return { ok: false, message: "No pudimos iniciar el ingreso con passkey." };
  return {
    ok: true,
    challenge: { challengeId: data.challenge_id, options: { ...data.options, extensions: undefined } },
  };
}

export async function finishPasskeySignIn(challengeId: string, credential: CredentialJSON): Promise<AuthResult> {
  const supabase = await createSupabaseClient();
  const { error } = await supabase.auth.passkey.verifyAuthentication({
    challengeId,
    credential: asCredential(credential),
  });
  if (error)
    return {
      ok: false,
      message: passkeyMessage(
        error,
        "No reconocimos esa passkey. Entra con el código del correo y regístrala de nuevo.",
      ),
    };
  /**
   * ! La cuenta compartida de la caseta no entra con passkey (en su equipo entraría cualquiera): la base no reconoce
   * ! esa sesión (session_verified()), así que se cierra y se explica.
   */
  const { data: verified } = await supabase.rpc("session_verified");
  if (verified === false) {
    await supabase.auth.signOut();
    return { ok: false, message: "La cuenta de conserjería entra con el código del correo, no con passkey." };
  }
  return { ok: true };
}

export async function startPasskeyRegistration(): Promise<RegistrationChallengeResult> {
  const supabase = await createSupabaseClient();
  const { data, error } = await supabase.auth.passkey.startRegistration();
  if (error?.code === "insufficient_aal") return { ok: false, message: needsTotpCode };
  if (error) return { ok: false, message: "No pudimos iniciar el registro de la passkey." };
  return {
    ok: true,
    challenge: { challengeId: data.challenge_id, options: { ...data.options, extensions: undefined } },
  };
}

/** Devuelve el id de la passkey nueva: el navegador lo recuerda para saber cuál es la de este dispositivo. */
export async function finishPasskeyRegistration(
  challengeId: string,
  credential: CredentialJSON,
): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const supabase = await createSupabaseClient();
  const { data, error } = await supabase.auth.passkey.verifyRegistration({
    challengeId,
    credential: asCredential(credential),
  });
  return error
    ? { ok: false, message: passkeyMessage(error, "No pudimos registrar la passkey.") }
    : { ok: true, id: data.id };
}

export async function listPasskeys(): Promise<PasskeyItem[]> {
  const supabase = await createSupabaseClient();
  const { data, error } = await supabase.auth.passkey.list();
  if (error) throw new Error(`No se pudieron leer las passkeys: ${error.message}`);
  return data.map((item) => ({ id: item.id, createdAt: item.created_at, lastUsedAt: item.last_used_at }));
}

export async function deletePasskey(passkeyId: string): Promise<AuthResult> {
  const supabase = await createSupabaseClient();
  const { error } = await supabase.auth.passkey.delete({ passkeyId });
  if (error?.code === "insufficient_aal") return { ok: false, message: needsTotpCode };
  return error ? { ok: false, message: "No pudimos quitar la passkey. Recarga la página." } : { ok: true };
}

const needsTotpCode = "Primero confirma con el código de la app.";

/**
 * ! Con la app de códigos activa, Supabase exige una sesión verificada con ella (aal2) para agregar o
 * ! quitar passkeys. Quien entró con la passkey tiene aal1 (la passkey basta para entrar): antes de
 * ! administrarlas confirma el código de la app.
 */
export async function passkeysNeedTotp(): Promise<boolean> {
  const supabase = await createSupabaseClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub || data.claims.aal === "aal2") return false;
  return Boolean(await getTotpFactorId());
}

/**
 * * App de códigos (TOTP): segundo factor después del código del correo. Mientras no se ingresa el de la
 * * app, la base no reconoce la sesión (`session_verified()`): ni la app ni quien llame a la API ven datos.
 */

export type TotpEnrollment =
  { ok: true; factorId: string; qrCode: string; secret: string } | { ok: false; message: string };

const codeError = { ok: false, message: "El código tiene 6 dígitos." } as const;
const wrongCode = "El código no es correcto o ya cambió. Escribe el que muestra ahora la app.";

/** La app de códigos ya activa (verificada) de la sesión, si tiene. */
export async function getTotpFactorId(): Promise<string | undefined> {
  const supabase = await createSupabaseClient();
  const { data } = await supabase.auth.mfa.listFactors();
  return data?.totp.find((factor) => factor.status === "verified")?.id;
}

/** Empieza a activarla: entrega el QR y la clave para la app. Lo que quedó a medias antes se descarta. */
export async function startTotpEnrollment(): Promise<TotpEnrollment> {
  const supabase = await createSupabaseClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const factor of factors?.all ?? []) {
    if (factor.factor_type === "totp" && factor.status !== "verified")
      await supabase.auth.mfa.unenroll({ factorId: factor.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", issuer: site.shortName });
  if (error) return { ok: false, message: "No pudimos preparar la app de códigos. Inténtalo de nuevo." };
  return { ok: true, factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

/** Termina de activarla con el primer código de la app (así se sabe que quedó bien configurada). */
export async function confirmTotpEnrollment(factorId: string, code: string): Promise<AuthResult> {
  if (!/^\d{6}$/.test(code)) return codeError;
  const supabase = await createSupabaseClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  return error ? { ok: false, message: wrongCode } : { ok: true };
}

/** Código de la app después del código del correo (o para desactivarla, que lo exige). */
export async function verifyTotp(code: string): Promise<AuthResult> {
  if (!/^\d{6}$/.test(code)) return codeError;
  const factorId = await getTotpFactorId();
  if (!factorId) return { ok: false, message: "No tienes la app de códigos activa." };
  const supabase = await createSupabaseClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  return error ? { ok: false, message: wrongCode } : { ok: true };
}

/** Desactivarla pide un código de la app: quien tomó el celular desbloqueado no la apaga solo con eso. */
export async function removeTotp(code: string): Promise<AuthResult> {
  const verified = await verifyTotp(code);
  if (!verified.ok) return verified;
  const factorId = await getTotpFactorId();
  const supabase = await createSupabaseClient();
  const { error } = await supabase.auth.mfa.unenroll({ factorId: factorId ?? "" });
  return error ? { ok: false, message: "No pudimos desactivar la app de códigos." } : { ok: true };
}

/** Hay sesión, pero falta el código de la app: la base aún no la reconoce. */
export async function secondFactorPending(): Promise<boolean> {
  const supabase = await createSupabaseClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims.sub) return false;
  const { data, error } = await supabase.rpc("session_verified");
  return !error && data === false;
}
