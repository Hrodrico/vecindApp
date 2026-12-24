import { isAuthApiError, type VerifyPasskeyAuthenticationParams } from "@supabase/supabase-js";
import type { AuthFailure, AuthProvider } from "@/lib/auth-types";
import type { CredentialJSON } from "@/lib/webauthn";
import { createSupabaseClient } from "./server";

/**
 * Cuentas en Supabase Auth, sin contraseñas.
 * * Solo correos habilitados: el Auth Hook `hook_before_user_created` rechaza cualquier otro
 * * al crear la cuenta, y la cuenta nueva queda vinculada a su persona (tabla people).
 */

function failure(error: unknown): AuthFailure {
  if (!isAuthApiError(error)) return { ok: false, reason: "unknown" };
  if (error.status === 429 || error.code === "over_email_send_rate_limit") return { ok: false, reason: "rate-limited" };
  if (error.code === "otp_expired") return { ok: false, reason: "expired" };
  // * El Auth Hook rechazó el correo: su mensaje ya está en español (ver migración de auth).
  const explained = error.message.includes("no está habilitado");
  if (error.status === 403 || error.code === "hook_timeout" || explained)
    return { ok: false, reason: "not-allowed", ...(explained && { message: error.message }) };
  return { ok: false, reason: "unknown" };
}

const passkeyFailure = (error: { code?: string }): AuthFailure => ({
  ok: false,
  reason:
    error.code === "insufficient_aal"
      ? "needs-totp"
      : isAuthApiError(error) && error.code === "webauthn_challenge_expired"
        ? "expired"
        : "unknown",
});

const unknown: AuthFailure = { ok: false, reason: "unknown" };

/**
 * Credencial de una ceremonia, ya revisada con `isCredentialJSON()`: lo demás lo valida Supabase (firma,
 * desafío, origen).
 */
const asCredential = (credential: CredentialJSON) =>
  credential as unknown as VerifyPasskeyAuthenticationParams["credential"];

export const supabaseAuth: AuthProvider = {
  async requestCode(email, communityName) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: true,
        /**
         * * Nombre del condominio para el correo (`{{ .Data.community_name }}` en la plantilla). Supabase lo
         * * guarda al crear la cuenta; en las siguientes ya está. Solo es texto del correo: no da permisos.
         */
        data: { community_name: communityName },
      },
    });
    return error ? failure(error) : { ok: true };
  },

  async verifyCode(email, code) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
    return error ? failure(error) : { ok: true };
  },

  async signOut() {
    const supabase = await createSupabaseClient();
    await supabase.auth.signOut();
  },

  async getSessionLevel() {
    const supabase = await createSupabaseClient();
    const { data } = await supabase.auth.getClaims();
    if (!data?.claims.sub) return "none";
    return data.claims.aal === "aal2" ? "second-factor" : "single";
  },

  async isSessionVerified() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("session_verified");
    return error ? null : data;
  },

  // * Passkeys sin extensiones: la app no las usa y sus binarios no pasan por JSON.
  async startPasskeySignIn() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.auth.passkey.startAuthentication();
    if (error) return passkeyFailure(error);
    return {
      ok: true,
      challenge: { challengeId: data.challenge_id, options: { ...data.options, extensions: undefined } },
    };
  },

  async finishPasskeySignIn(challengeId, credential) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.auth.passkey.verifyAuthentication({
      challengeId,
      credential: asCredential(credential),
    });
    return error ? passkeyFailure(error) : { ok: true };
  },

  async startPasskeyRegistration() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.auth.passkey.startRegistration();
    if (error) return passkeyFailure(error);
    return {
      ok: true,
      challenge: { challengeId: data.challenge_id, options: { ...data.options, extensions: undefined } },
    };
  },

  async finishPasskeyRegistration(challengeId, credential) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.auth.passkey.verifyRegistration({
      challengeId,
      credential: asCredential(credential),
    });
    return error ? passkeyFailure(error) : { ok: true, id: data.id };
  },

  async listPasskeys() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.auth.passkey.list();
    if (error) throw new Error(`No se pudieron leer las passkeys: ${error.message}`);
    return data.map((item) => ({ id: item.id, createdAt: item.created_at, lastUsedAt: item.last_used_at }));
  },

  async deletePasskey(passkeyId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.auth.passkey.delete({ passkeyId });
    return error ? passkeyFailure(error) : { ok: true };
  },

  async getTotpFactorId() {
    const supabase = await createSupabaseClient();
    const { data } = await supabase.auth.mfa.listFactors();
    return data?.totp.find((factor) => factor.status === "verified")?.id;
  },

  async startTotp(issuer) {
    const supabase = await createSupabaseClient();
    const { data: factors } = await supabase.auth.mfa.listFactors();
    for (const factor of factors?.all ?? []) {
      if (factor.factor_type === "totp" && factor.status !== "verified")
        await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", issuer });
    if (error) return unknown;
    return { ok: true, factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
  },

  async verifyTotp(factorId, code) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    return error ? unknown : { ok: true };
  },

  async removeTotp(factorId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    return error ? unknown : { ok: true };
  },
};
