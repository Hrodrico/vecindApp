"use client";

import { useActionState } from "react";

export type LoginFormState = {
  step: "email" | "code";
  email?: string;
  error?: string;
  /** Aviso que no es error, ej: "Te enviamos un código nuevo". */
  notice?: string;
};

/** Qué hizo la persona: pedir (o volver a pedir) el código, ingresarlo o cambiar de correo. */
export type LoginIntent = "request" | "verify" | "reset";

const intent = { request: "request", verify: "verify", reset: "reset" } as const satisfies Record<
  LoginIntent,
  LoginIntent
>;

type Props = {
  /** Server Action que recibe `intent`, `email` y `code`. Al verificar el código, redirige. */
  action: (state: LoginFormState, formData: FormData) => Promise<LoginFormState>;
};

const fieldClass = "h-12 w-full rounded-xl border border-border bg-background px-3 text-base";
const primaryButton =
  "h-12 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:active:scale-100";
const linkButton = "min-h-11 px-2 text-sm font-semibold text-primary underline disabled:opacity-50";

/**
 * Ingreso sin contraseña: la persona escribe su correo (debe estar habilitado por la administración)
 * y luego el código de 6 dígitos que le llega. Funciona también sin JavaScript.
 */
export function LoginForm({ action }: Props) {
  const [state, formAction, pending] = useActionState(action, { step: "email" });

  return (
    <form action={formAction} className="w-full max-w-sm space-y-4 text-left">
      {state.step === "email" ? (
        <div>
          <label htmlFor="login-email" className="mb-1 block text-sm font-semibold">
            Correo
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            defaultValue={state.email}
            className={fieldClass}
          />
        </div>
      ) : (
        <div>
          <input type="hidden" name="email" value={state.email} />
          <label htmlFor="login-code" className="mb-1 block text-sm font-semibold">
            Código de 6 dígitos
          </label>
          <p id="login-code-help" className="mb-2 text-sm text-muted">
            Lo enviamos a <span className="font-semibold text-foreground">{state.email}</span>. Revisa también el spam.
          </p>
          <input
            id="login-code"
            name="code"
            required
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            aria-describedby="login-code-help"
            // * Centrado y grande como en el correo. El indent compensa el espacio que deja el tracking tras el último dígito.
            className="h-14 w-full rounded-xl border border-border bg-background px-3 text-center indent-[0.5em] text-2xl font-bold tracking-[0.5em] tabular-nums"
          />
        </div>
      )}

      <div aria-live="polite" className="min-h-6">
        {state.error ? (
          <p role="alert" className="font-semibold text-foreground">
            {state.error}
          </p>
        ) : (
          state.notice && (
            <p role="status" className="font-semibold text-primary">
              {state.notice}
            </p>
          )
        )}
      </div>

      {state.step === "email" ? (
        <button type="submit" name="intent" value={intent.request} disabled={pending} className={primaryButton}>
          {pending ? "Enviando…" : "Enviarme un código"}
        </button>
      ) : (
        <>
          <button type="submit" name="intent" value={intent.verify} disabled={pending} className={primaryButton}>
            {pending ? "Verificando…" : "Ingresar"}
          </button>
          <div className="flex flex-wrap justify-center gap-2">
            {/* * formNoValidate: reenviar o cambiar de correo no exige haber escrito el código. */}
            <button
              type="submit"
              name="intent"
              value={intent.request}
              formNoValidate
              disabled={pending}
              className={linkButton}
            >
              Enviar otro código
            </button>
            <button
              type="submit"
              name="intent"
              value={intent.reset}
              formNoValidate
              disabled={pending}
              className={linkButton}
            >
              Usar otro correo
            </button>
          </div>
        </>
      )}
    </form>
  );
}
