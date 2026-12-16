"use client";

import { useState } from "react";
import { Alert, type AlertSeverity } from "@/components/ui/Alert";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { useResultAction } from "@/components/ui/useNotifyResult";

type Props = {
  action: ResultAction;
  /** El botón que abre la confirmación, ej: "Encender ahora". */
  trigger: string;
  triggerVariant?: "primary" | "secondary" | "danger";
  /** La pregunta y qué pasa si se confirma. */
  title: string;
  text: string;
  /** El botón que confirma y el que vuelve atrás, ej: "Mantener la mantención". */
  confirm: string;
  keep: string;
  /** `dangerSolid` (relleno en rojo) si deja a todos fuera o quita algo; `primary` si lo devuelve. */
  confirmVariant?: "primary" | "dangerSolid";
  severity?: AlertSeverity;
  /** Campo de motivo opcional (al encender ahora). */
  reason?: { maxLength: number };
  /** Controlada desde afuera (ver `DowntimeActions`): si la confirmación está abierta y cómo cambiarla. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

/**
 * Acción del modo mantención que pide confirmar: como las demás confirmaciones, el aviso con la pregunta y los
 * botones aparte, en un panel de fondo neutro.
 */
export function DowntimeConfirm({
  action,
  trigger,
  triggerVariant = "secondary",
  title,
  text,
  confirm,
  keep,
  confirmVariant = "dangerSolid",
  severity = "warning",
  reason,
  open,
  onOpenChange,
}: Props) {
  const [own, setOwn] = useState(false);
  const confirming = open ?? own;
  const setConfirming = onOpenChange ?? setOwn;
  // * El estado cambia con el éxito (la página se recarga sin este botón): se notifica al responder.
  const [, formAction, pending] = useResultAction(action, idle, { errors: true });

  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className={buttonClass(triggerVariant)}>
        {trigger}
      </button>
    );
  }
  return (
    <form action={formAction} className="space-y-3 rounded-2xl bg-surface p-3">
      <Alert severity={severity}>
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5">{text}</p>
      </Alert>
      {reason && (
        <RichTextEditor
          id="downtime-start-reason"
          name="reason"
          label={
            <>
              Motivo <span className="font-normal text-muted">(opcional)</span>
            </>
          }
          rows={3}
          maxLength={reason.maxLength}
          placeholder={"Ej:\n- Módulo de Mantención\n- Módulo de Encomiendas"}
          emojis={false}
        />
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className={buttonClass(confirmVariant, "sm")}>
          {confirm}
        </button>
        <button type="button" onClick={() => setConfirming(false)} className={buttonClass("secondary", "sm")}>
          {keep}
        </button>
      </div>
    </form>
  );
}
