"use client";

import { useActionState, useEffect } from "react";
import { useClose } from "@/components/ui/CloseOnSuccess";
import { keepFocus } from "@/components/ui/keep-focus";
import { notify } from "@/components/ui/notify";

type Result = { status: string; message?: string };

/** Resultados ya notificados: React puede repetir el efecto (StrictMode) y no debe salir dos veces. */
const notified = new WeakSet<object>();

function report(result: Result, errors: boolean, success = true) {
  if (!result.message || notified.has(result)) return;
  if (result.status === "success" && success) notify.success(result.message);
  else if (result.status === "error" && errors) notify.error(result.message);
  else return;
  notified.add(result);
}

/**
 * Notifica cada resultado nuevo de una acción: siempre el éxito y, con `errors`, también el error (en un
 * botón suelto, como borrar, no hay un campo junto al cual mostrarlo). Para formularios que siguen en
 * pantalla después de la acción (ver `useResultAction` si no).
 */
export function useNotifyResult(state: Result, { errors = false } = {}) {
  useEffect(() => report(state, errors), [state, errors]);
}

/**
 * `useActionState` que notifica apenas la acción responde, antes de pintar el resultado. Con el éxito también cierra el
 * panel donde está el formulario (salvo con `success: false`) y cuida que el foco no se pierda si el botón desaparece.
 * ! Para formularios que desaparecen con el éxito (borrar un comentario, cancelar una reserva, mudar a
 * ! alguien): con un efecto, el formulario ya no existe cuando correría y el aviso se perdería.
 */
export function useResultAction<S extends Result>(
  action: (state: S, formData: FormData) => Promise<S>,
  initial: S,
  { errors = false, success = true } = {},
) {
  const close = useClose();
  // * S nunca es una Promise (es el resultado), así que Awaited<S> es S: el cast solo acompaña a TypeScript.
  return useActionState<S, FormData>(async (state, formData) => {
    const restoreFocus = keepFocus();
    const result = await action(state as S, formData);
    report(result, errors, success);
    if (result.status === "success" && success) close?.();
    restoreFocus();
    return result;
  }, initial as Awaited<S>);
}
