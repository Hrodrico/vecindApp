"use client";

import { FingerprintIcon } from "@/components/ui/icons";
import { usePasskeyCeremony, usePasskeySupport, type FinishPasskey } from "@/components/security/usePasskeyCeremony";
import type { SignInChallengeResult } from "@/lib/webauthn";
import { FieldError } from "@/components/ui/FormField";

type Props = {
  /** Server Action: desafío de Supabase para entrar. */
  start: () => Promise<SignInChallengeResult>;
  /** Server Action: verifica la passkey y, si sirve, redirige a la app. */
  finish: FinishPasskey;
};

/**
 * "Entrar con huella o Face ID": para quien registró una passkey en Mi Perfil. El navegador ofrece las
 * passkeys de este sitio, sin escribir el correo. Sin soporte en el navegador, no aparece.
 */
export function PasskeySignIn({ start, finish }: Props) {
  const supported = usePasskeySupport();
  const { run, pending, error } = usePasskeyCeremony("sign-in", start, finish);
  if (!supported) return null;

  return (
    <div className="w-full max-w-sm space-y-2 text-left">
      <div className="flex items-center gap-3 text-sm text-muted" aria-hidden>
        <span className="h-px flex-1 bg-border" />o<span className="h-px flex-1 bg-border" />
      </div>
      <button
        type="button"
        onClick={run}
        disabled={pending}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-full border border-border px-6 font-semibold transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:border-accent not-disabled:hover:bg-accent/15 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none"
      >
        <FingerprintIcon className="h-6 w-6" />
        {pending ? "Esperando la huella…" : "Entrar con huella o Face ID"}
      </button>
      {error && (
        <div role="alert">
          <FieldError>{error}</FieldError>
        </div>
      )}
    </div>
  );
}
