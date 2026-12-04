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
  /**
   * Sin notificación de éxito cuando el cambio ya se ve en pantalla (ej: subir o bajar, que se anima): el
   * mensaje se anuncia solo al lector de pantalla. Los errores se notifican igual.
   */
  quiet?: boolean;
};

/**
 * Formulario de una acción de un botón (cancelar, borrar, reactivar…): su resultado, éxito o error, sale
 * como notificación. Sin JavaScript, la acción se ejecuta igual (solo sin notificación).
 */
export function ActionForm({ action, children, className, quiet = false }: Props) {
  // * La fila suele desaparecer con el éxito (ej: el comentario borrado): se notifica al responder.
  const [state, formAction] = useResultAction(action, idle, { errors: true, success: !quiet });
  return (
    <form action={formAction} className={className}>
      {children}
      {quiet && (
        <p aria-live="polite" className="sr-only">
          {state.status === "success" ? state.message : ""}
        </p>
      )}
    </form>
  );
}
