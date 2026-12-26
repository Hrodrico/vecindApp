"use client";

import { MailIcon } from "@/components/ui/icons";
import { REQUIRED_MESSAGE } from "@/lib/form-schemas";
import { useActionState, useState, type FormEvent } from "react";
import { normalizeEmail } from "@/lib/contact";
import { controlClass, FieldError } from "@/components/ui/FormField";
import { CodeInput } from "./CodeInput";
import { ClearableInput } from "@/components/ui/ClearableInput";
import { KeepScreen } from "@/components/ui/KeepScreen";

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

/** Error del correo antes de enviarlo (misma regla que el servidor: `normalizeEmail`). */
export function emailError(value: string): string | undefined {
  if (!value.trim()) return REQUIRED_MESSAGE;
  if (!normalizeEmail(value)) return "Revisa el correo: debe ser como nombre@correo.cl.";
  return undefined;
}
const primaryButton =
  "h-12 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50 transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none motion-reduce:transform-none not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground";
const linkButton = "min-h-11 px-2 text-sm font-semibold text-primary underline disabled:opacity-50";

/**
 * Ingreso sin contraseña: la persona escribe su correo (debe estar habilitado por la administración)
 * y luego el código de 6 dígitos que le llega. Funciona también sin JavaScript.
 */
export function LoginForm({ action }: Props) {
  const [state, formAction, pending] = useActionState(action, { step: "email" });
  // * Error al salir del campo o al enviar; si ya está en rojo, se revisa al escribir.
  const [localError, setLocalError] = useState<string>();
  // * El error del servidor (ej: correo no habilitado) se oculta apenas la persona corrige el correo.
  const [editedAfter, setEditedAfter] = useState<LoginFormState>();
  const emailStep = state.step === "email";
  const fieldError = emailStep ? (localError ?? (editedAfter === state ? undefined : state.error)) : undefined;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (!emailStep) return;
    const input = event.currentTarget.elements.namedItem("email") as HTMLInputElement | null;
    const error = emailError(input?.value ?? "");
    if (!error) return;
    // * Sin enviar: el error queda bajo el campo y el foco vuelve a él.
    event.preventDefault();
    setLocalError(error);
    input?.focus();
  }

  return (
    <form
      action={formAction}
      onSubmit={onSubmit}
      noValidate={emailStep}
      className="w-full max-w-sm space-y-4 text-left"
    >
      {/* * Al ingresar, esta pantalla sigue a la vista hasta que la siguiente está lista. */}
      <KeepScreen />
      {emailStep ? (
        <div>
          {/* * Sin la etiqueta a la vista (el texto de ejemplo dice qué va): más compacto; el lector de pantalla la lee. */}
          <label htmlFor="login-email" className="sr-only">
            Correo
          </label>
          <div className="relative">
            <MailIcon
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 z-10 h-5 w-5 -translate-y-1/2 text-muted"
            />
            <ClearableInput
              id="login-email"
              clearLabel="Borrar el correo"
              name="email"
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              placeholder="Tu correo electrónico"
              defaultValue={state.email}
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={fieldError ? "login-email-error" : undefined}
              onBlur={(e) => {
                if (e.target.value.trim()) setLocalError(emailError(e.target.value));
              }}
              onChange={(e) => {
                setEditedAfter(state);
                if (localError) setLocalError(emailError(e.target.value));
              }}
              className={`${controlClass(fieldError)} pl-10`}
            />
          </div>
          {fieldError && (
            <div role="alert">
              <FieldError id="login-email-error">{fieldError}</FieldError>
            </div>
          )}
        </div>
      ) : (
        <div>
          <input type="hidden" name="email" value={state.email} />
          <label htmlFor="login-code" className="mb-1 block text-sm font-semibold">
            Código de 6 dígitos
          </label>
          <p id="login-code-help" className="mb-2 text-sm text-muted">
            Lo enviamos a <span className="font-semibold text-foreground">{state.email}</span>.
            <span className="block">Revisa también el spam o promociones. Si no llega en un minuto, pide otro.</span>
          </p>
          <CodeInput id="login-code" name="code" describedBy="login-code-help" invalid={Boolean(state.error)} />
        </div>
      )}

      <div aria-live="polite">
        {/* * En el paso del correo, el error va bajo el campo. */}
        {state.error && !emailStep ? (
          <div role="alert">
            <FieldError>{state.error}</FieldError>
          </div>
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
          {pending ? "Enviando…" : "Enviar código de acceso"}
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
