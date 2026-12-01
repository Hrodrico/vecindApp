import { isAuthApiError } from "@supabase/supabase-js";
import { site } from "@/lib/site";
import { createSupabaseClient } from "@/lib/supabase/server";

/**
 * Ingreso con código de 6 dígitos al correo (Supabase Auth, sin contraseñas).
 * * Solo correos habilitados: el Auth Hook `hook_before_user_created` rechaza cualquier otro
 * * al crear la cuenta, y la cuenta nueva queda vinculada a su persona (tabla people).
 */

export type AuthResult = { ok: true } | { ok: false; message: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  return EMAIL.test(email) ? email : null;
}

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
  return error ? { ok: false, message: authMessage(error, "No pudimos enviar el código. Inténtalo de nuevo.") } : { ok: true };
}

export async function verifyLoginCode(email: string, code: string): Promise<AuthResult> {
  if (!/^\d{6}$/.test(code)) return { ok: false, message: "El código tiene 6 dígitos." };
  const supabase = await createSupabaseClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  return error ? { ok: false, message: authMessage(error, "No pudimos verificar el código. Inténtalo de nuevo.") } : { ok: true };
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseClient();
  await supabase.auth.signOut();
}
