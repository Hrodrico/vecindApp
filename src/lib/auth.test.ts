import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthFailureReason, AuthProvider } from "@/lib/auth-types";

const auth = vi.hoisted(
  () => new Proxy({} as Record<string, unknown>, { get: (target, key: string) => (target[key] ??= vi.fn()) }),
) as unknown as { [Key in keyof AuthProvider]: ReturnType<typeof vi.fn<AuthProvider[Key]>> };
vi.mock("@/lib/provider", () => ({ provider: { auth } }));

import {
  deletePasskey,
  finishPasskeyRegistration,
  finishPasskeySignIn,
  passkeysNeedTotp,
  removeTotp,
  requestLoginCode,
  secondFactorPending,
  startPasskeyRegistration,
  verifyLoginCode,
  verifyTotp,
} from "./auth";

const fails = (reason: AuthFailureReason, message?: string) => ({ ok: false as const, reason, message });
const message = async (result: Promise<{ ok: boolean; message?: string }>) => (await result).message;

beforeEach(() => {
  for (const mock of Object.values(auth)) mock.mockReset();
});

describe("código del correo", () => {
  it.each([
    ["rate-limited", "Pediste varios códigos seguidos. Espera un minuto antes de pedir otro."],
    ["not-allowed", "Este correo no está habilitado. Pide a la administración que lo agregue."],
    ["unknown", "No pudimos enviar el código. Inténtalo de nuevo."],
  ] as const)("al pedirlo, explica %s", async (reason, text) => {
    auth.requestCode.mockResolvedValue(fails(reason));
    expect(await message(requestLoginCode("a@example.com"))).toBe(text);
  });

  it("si la base explica por qué no está habilitado, muestra su mensaje", async () => {
    auth.requestCode.mockResolvedValue(fails("not-allowed", "El correo no está habilitado en esta comunidad."));
    expect(await message(requestLoginCode("a@example.com"))).toBe("El correo no está habilitado en esta comunidad.");
  });

  it("al verificarlo, revisa el formato antes de llamar al proveedor", async () => {
    expect(await message(verifyLoginCode("a@example.com", "12"))).toBe("El código tiene 6 dígitos.");
    expect(auth.verifyCode).not.toHaveBeenCalled();
    auth.verifyCode.mockResolvedValue(fails("expired"));
    expect(await message(verifyLoginCode("a@example.com", "123456"))).toBe(
      "El código no es válido o ya venció. Pide uno nuevo.",
    );
    auth.verifyCode.mockResolvedValue({ ok: true });
    expect(await verifyLoginCode("a@example.com", "123456")).toEqual({ ok: true });
  });
});

describe("passkeys", () => {
  it("entra con una reconocida", async () => {
    auth.finishPasskeySignIn.mockResolvedValue({ ok: true });
    auth.isSessionVerified.mockResolvedValue(true);
    expect(await finishPasskeySignIn("1", {})).toEqual({ ok: true });
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it("la cuenta de la caseta no entra con passkey: cierra la sesión que se abrió", async () => {
    auth.finishPasskeySignIn.mockResolvedValue({ ok: true });
    auth.isSessionVerified.mockResolvedValue(false);
    expect(await message(finishPasskeySignIn("1", {}))).toContain("La cuenta de conserjería");
    expect(auth.signOut).toHaveBeenCalledOnce();
  });

  it("distingue la que se demoró de la que no se reconoce", async () => {
    auth.finishPasskeySignIn.mockResolvedValue(fails("expired"));
    expect(await message(finishPasskeySignIn("1", {}))).toBe("Pasó mucho tiempo. Inténtalo de nuevo.");
    auth.finishPasskeySignIn.mockResolvedValue(fails("unknown"));
    expect(await message(finishPasskeySignIn("1", {}))).toContain("No reconocimos esa passkey.");
    auth.finishPasskeyRegistration.mockResolvedValue(fails("unknown"));
    expect(await message(finishPasskeyRegistration("1", {}))).toBe("No pudimos registrar la passkey.");
  });

  it("con la app de códigos activa, pide su código antes de agregar o quitar", async () => {
    auth.startPasskeyRegistration.mockResolvedValue(fails("needs-totp"));
    auth.deletePasskey.mockResolvedValue(fails("needs-totp"));
    expect(await message(startPasskeyRegistration())).toBe("Primero confirma con el código de la app.");
    expect(await message(deletePasskey("1"))).toBe("Primero confirma con el código de la app.");
  });

  it.each([
    ["none", "app", false],
    ["second-factor", "app", false],
    ["single", "app", true],
    ["single", undefined, false],
  ] as const)("sesión %s con app de códigos %s: ¿pide el código? %s", async (level, factor, expected) => {
    auth.getSessionLevel.mockResolvedValue(level);
    auth.getTotpFactorId.mockResolvedValue(factor);
    expect(await passkeysNeedTotp()).toBe(expected);
  });
});

describe("app de códigos", () => {
  it("un código equivocado no pasa, y sin la app activa se explica", async () => {
    expect(await message(verifyTotp("abc"))).toBe("El código tiene 6 dígitos.");
    expect(await message(verifyTotp("123456"))).toBe("No tienes la app de códigos activa.");
    auth.getTotpFactorId.mockResolvedValue("app");
    auth.verifyTotp.mockResolvedValue(fails("unknown"));
    expect(await message(verifyTotp("123456"))).toContain("El código no es correcto o ya cambió.");
  });

  it("no se desactiva sin un código correcto", async () => {
    auth.getTotpFactorId.mockResolvedValue("app");
    auth.verifyTotp.mockResolvedValue(fails("unknown"));
    expect((await removeTotp("123456")).ok).toBe(false);
    expect(auth.removeTotp).not.toHaveBeenCalled();
    auth.verifyTotp.mockResolvedValue({ ok: true });
    auth.removeTotp.mockResolvedValue({ ok: true });
    expect(await removeTotp("123456")).toEqual({ ok: true });
    expect(auth.removeTotp).toHaveBeenCalledWith("app");
  });
});

describe("secondFactorPending", () => {
  it.each([
    ["none", false, false],
    ["single", false, true],
    ["single", true, false],
    // * Si no se pudo saber, no se manda a la persona a pedir un código que quizás no tiene.
    ["single", null, false],
  ] as const)("sesión %s, verificada %s → %s", async (level, verified, expected) => {
    auth.getSessionLevel.mockResolvedValue(level);
    auth.isSessionVerified.mockResolvedValue(verified);
    expect(await secondFactorPending()).toBe(expected);
  });
});
