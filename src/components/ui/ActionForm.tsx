"use client";

import type { ReactNode } from "react";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { useResultAction } from "@/components/ui/useNotifyResult";

type Props = {
  /** Server Action que devuelve el resultado (ej: "Comentario borrado."). */
  action: ResultAction;
  /** Campos ocultos y el botón. */
  children: ReactNode;
  className?: string;
};

/**
 * Formulario de una acción de un botón (cancelar, borrar, reactivar…): su resultado, éxito o error, sale
 * como notificación. Sin JavaScript, la acción se ejecuta igual (solo sin notificación).
 */
export function ActionForm({ action, children, className }: Props) {
  // * La fila suele desaparecer con el éxito (ej: el comentario borrado): se notifica al responder.
  const [, formAction] = useResultAction(action, idle, { errors: true });
  return (
    <form action={formAction} className={className}>
      {children}
    </form>
  );
}
