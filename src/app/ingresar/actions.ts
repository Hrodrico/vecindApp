"use server";

import { redirect } from "next/navigation";
import { requestLoginCode, verifyLoginCode } from "@/lib/auth";
import { normalizeEmail } from "@/lib/contact";
import { demoMode } from "@/lib/demo-mode";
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
    redirect("/");
  }

  const result = await requestLoginCode(email);
  if (!result.ok) return { step: state.step, email, error: result.message };
  return {
    step: "code",
    email,
    notice: state.step === "code" ? "Te enviamos un código nuevo." : undefined,
  };
}
