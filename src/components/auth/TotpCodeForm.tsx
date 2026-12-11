"use client";

import type { ReactNode } from "react";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { useResultAction } from "@/components/ui/useNotifyResult";
import { FieldError } from "@/components/ui/FormField";
import { buttonClass } from "@/components/ui/button-styles";
import { CodeInput } from "./CodeInput";

type Props = {
  /** Recibe `code` (y los campos de `children`); al ingresar, redirige o devuelve el éxito. */
  action: ResultAction;
  id: string;
  label: string;
  help?: string;
  submitLabel: string;
  pendingLabel: string;
  /** Campos ocultos, ej: el factor que se está activando. */
  children?: ReactNode;
  /** Botón de menos peso (ej: desactivar). */
  secondary?: boolean;
  /** Botón para volver sin enviar (ej: "Cancelar" al activarla), junto al principal como en los demás formularios. */
  cancel?: ReactNode;
};

/** Código de 6 dígitos de la app de códigos: al ingresar, para activarla y para desactivarla. */
export function TotpCodeForm({
  action,
  id,
  label,
  help,
  submitLabel,
  pendingLabel,
  children,
  secondary,
  cancel,
}: Props) {
  // * Al activarla o desactivarla el formulario desaparece: se notifica al responder.
  const [state, formAction, pending] = useResultAction(action, idle);
  const error = state.status === "error" ? state.message : undefined;

  return (
    <form action={formAction} className="w-full max-w-sm space-y-3 text-left">
      {children}
      <div>
        <label htmlFor={id} className="mb-1 block text-sm font-semibold">
          {label}
        </label>
        {help && (
          <p id={`${id}-help`} className="mb-2 text-sm text-muted">
            {help}
          </p>
        )}
        <CodeInput id={id} name="code" describedBy={help ? `${id}-help` : undefined} invalid={Boolean(error)} />
        {error && (
          <div role="alert" className="mt-1">
            <FieldError>{error}</FieldError>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="submit"
          disabled={pending}
          className={`${buttonClass(secondary ? "secondary" : "primary")} w-full ${cancel ? "sm:w-auto" : ""}`}
        >
          {pending ? pendingLabel : submitLabel}
        </button>
        {cancel}
      </div>
    </form>
  );
}
