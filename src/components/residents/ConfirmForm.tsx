"use client";

import type { ReactNode } from "react";
import { Alert, type AlertSeverity } from "@/components/ui/Alert";
import { FormMessage } from "@/components/ui/FormMessage";
import { useResultAction } from "@/components/ui/useNotifyResult";
import type { ResidentAction, ResidentFormState } from "./types";

type Props = {
  action: ResidentAction;
  /** Campos ocultos, ej: `{ personId, active: "false" }`. */
  fields: Record<string, string>;
  /** La pregunta, ej: "¿Dar de baja a Ana Pérez?". */
  title: string;
  /** Qué pasa si se confirma. */
  text: string;
  button: string;
  /** `warning` (por defecto) si quita o restringe algo; `info` si lo devuelve (reactivar, desbloquear). */
  severity?: AlertSeverity;
  /** Algo que hay que responder antes de confirmar. */
  children?: ReactNode;
};

/**
 * Confirmación de una acción sobre una persona con su resultado (ej: quitar de la vivienda, dar de baja): el aviso
 * como en toda la app (ícono, pregunta y detalle) y el botón aparte, fuera del aviso.
 */
export function ConfirmForm({ action, fields, title, text, button, severity = "warning", children }: Props) {
  // * La persona sale del listado con el éxito: se notifica al responder (ver useResultAction).
  const [state, formAction, pending] = useResultAction<ResidentFormState>(action, { status: "idle" });
  return (
    <form action={formAction} className="space-y-3">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Alert severity={severity}>
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5">{text}</p>
      </Alert>
      {children}
      <FormMessage state={state} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 w-full rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none sm:w-auto"
      >
        {button}
      </button>
    </form>
  );
}
