"use client";

import type { ReactNode } from "react";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { useCloseOnSuccess } from "@/components/ui/CloseOnSuccess";
import { useResultAction } from "@/components/ui/useNotifyResult";

type Props = {
  /** Server Action que devuelve el resultado (ej: "Comentario borrado."). */
  action: ResultAction;
  /** Campos ocultos y el botón. */
  children: ReactNode;
  /** ! Para separar los elementos, `flex` o `grid` con `gap-*`: `space-y-*` no atraviesa el fieldset de adentro. */
  className?: string;
  /**
   * Sin notificación de éxito cuando el cambio ya se ve en pantalla (ej: subir o bajar, que se anima): el
   * mensaje se anuncia solo al lector de pantalla. Los errores se notifican igual.
   */
  quiet?: boolean;
};

/**
 * Formulario de una acción de un botón (cancelar, borrar, reactivar…): su resultado, éxito o error, sale
 * como notificación. Mientras la acción responde, el botón no se puede volver a tocar (dos toques seguidos
 * la enviarían dos veces). Sin JavaScript, la acción se ejecuta igual (solo sin notificación).
 */
export function ActionForm({ action, children, className, quiet = false }: Props) {
  // * La fila suele desaparecer con el éxito (ej: el comentario borrado): se notifica al responder.
  const [state, formAction, pending] = useResultAction(action, idle, { errors: true, success: !quiet });
  // * Dentro de un panel del menú ⋮, el éxito lo cierra; no con `quiet`, que se toca varias veces (subir o bajar).
  useCloseOnSuccess(state, !quiet);
  return (
    <form action={formAction} className={className} aria-busy={pending || undefined}>
      {/* * Un fieldset deshabilitado deshabilita su botón sin que cada uso lo tenga que recibir. */}
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
      {quiet && (
        <p aria-live="polite" className="sr-only">
          {state.status === "success" ? state.message : ""}
        </p>
      )}
    </form>
  );
}
