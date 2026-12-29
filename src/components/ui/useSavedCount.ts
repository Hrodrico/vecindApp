"use client";

import { useState } from "react";

/**
 * * Cuántas veces se guardó con éxito. Como `key` de los campos, los deja en blanco para el siguiente: los que llevan su
 * * propio estado (fecha, hora, texto con formato) no se vacían con el reinicio del formulario. Con un error no cambia, y
 * * lo escrito se conserva.
 * ! Solo en el contenedor de los campos: si también se rearma el `FormMessage`, se pierde la orden de cerrar el panel.
 */
export function useSavedCount(state: { status: string }): number {
  const [seen, setSeen] = useState(state);
  const [count, setCount] = useState(0);
  if (state !== seen) {
    setSeen(state);
    if (state.status === "success") setCount(count + 1);
  }
  return count;
}
