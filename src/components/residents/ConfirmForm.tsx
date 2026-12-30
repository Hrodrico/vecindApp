"use client";

import type { ReactNode } from "react";
import { Alert, type AlertSeverity } from "@/components/ui/Alert";
import { buttonClass } from "@/components/ui/button-styles";
import { FormMessage } from "@/components/ui/FormMessage";
import { keepValues } from "@/components/ui/keep-values";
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
  /** Varias consecuencias, una por línea. */
  list?: string[];
  button: string;
  /** `warning` (por defecto) si quita o restringe algo; `info` si lo devuelve (reactivar, desbloquear). */
  severity?: AlertSeverity;
  /** Algo que hay que responder antes de confirmar. */
  children?: ReactNode;
  /** Con él, un "Cancelar" (un panel del menú ⋮ ya trae su X). */
  onCancel?: () => void;
};

/**
 * Confirmación de una acción sobre una persona con su resultado (ej: quitar de la vivienda, dar de baja): el aviso
 * como en toda la app (ícono, pregunta y detalle) y el botón aparte, fuera del aviso.
 */
export function ConfirmForm({
  action,
  fields,
  title,
  text,
  list = [],
  button,
  severity = "warning",
  children,
  onCancel,
}: Props) {
  // * La persona sale del listado con el éxito: se notifica al responder (ver useResultAction).
  const [state, formAction, pending] = useResultAction<ResidentFormState>(action, { status: "idle" });
  return (
    <form action={formAction} onReset={keepValues} className="space-y-3">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Alert severity={severity}>
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5">{text}</p>
        {list.length > 0 && (
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {list.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
      </Alert>
      {children}
      <FormMessage state={state} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {button}
        </button>
        {onCancel && (
          <button type="button" disabled={pending} onClick={onCancel} className={buttonClass("secondary")}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}
