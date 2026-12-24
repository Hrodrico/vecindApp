import { AuthApiError, AuthError } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Los errores de Supabase Auth → motivos de la app. */
const fake = vi.hoisted(() => ({ error: null as unknown }));
vi.mock("./server", () => {
  const respond = async () => ({ data: null, error: fake.error });
  return {
    createSupabaseClient: async () => ({
      auth: {
        signInWithOtp: respond,
        verifyOtp: respond,
        passkey: { startRegistration: respond, verifyAuthentication: respond, delete: respond },
      },
      rpc: respond,
    }),
  };
});

import { supabaseAuth as auth } from "./auth";

beforeEach(() => {
  fake.error = null;
});

describe("código del correo", () => {
  it.each([
    ["muchos seguidos", new AuthApiError("x", 429, undefined), "rate-limited"],
    ["límite de correos", new AuthApiError("x", 400, "over_email_send_rate_limit"), "rate-limited"],
    ["vencido", new AuthApiError("x", 403, "otp_expired"), "expired"],
    ["rechazado", new AuthApiError("x", 403, undefined), "not-allowed"],
    ["el hook no respondió", new AuthApiError("x", 500, "hook_timeout"), "not-allowed"],
    ["otro error", new AuthApiError("x", 500, undefined), "unknown"],
    ["sin red", new AuthError("x"), "unknown"],
  ])("%s", async (_, error, reason) => {
    fake.error = error;
    expect(await auth.verifyCode("a@example.com", "123456")).toEqual({ ok: false, reason });
  });

  it("conserva la explicación del Auth Hook", async () => {
    fake.error = new AuthApiError("Este correo no está habilitado.", 500, undefined);
    expect(await auth.requestCode("a@example.com", "Condominio")).toEqual({
      ok: false,
      reason: "not-allowed",
      message: "Este correo no está habilitado.",
    });
  });
});

describe("passkeys y sesión", () => {
  it("falta la app de códigos, se demoró u otro error", async () => {
    fake.error = new AuthApiError("x", 403, "insufficient_aal");
    expect(await auth.startPasskeyRegistration()).toEqual({ ok: false, reason: "needs-totp" });
    expect(await auth.deletePasskey("1")).toEqual({ ok: false, reason: "needs-totp" });
    fake.error = new AuthApiError("x", 400, "webauthn_challenge_expired");
    expect(await auth.finishPasskeySignIn("1", {})).toEqual({ ok: false, reason: "expired" });
    fake.error = new AuthError("x");
    expect(await auth.finishPasskeySignIn("1", {})).toEqual({ ok: false, reason: "unknown" });
  });

  it("si la base no responde, no se sabe si la sesión está verificada", async () => {
    fake.error = { message: "sin red" };
    expect(await auth.isSessionVerified()).toBeNull();
  });
});
