"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * Cierra un menú o panel abierto con Esc o al tocar fuera de `rootRef`. Con Esc, `onDismiss` recibe
 * `true` para que devuelva el foco al botón que lo abrió (quien usa teclado no queda perdido).
 */
export function useDismiss(open: boolean, rootRef: RefObject<HTMLElement | null>, onDismiss: (byKey: boolean) => void) {
  // * Siempre la última versión, sin volver a suscribirse en cada render.
  const dismiss = useRef(onDismiss);
  useEffect(() => {
    dismiss.current = onDismiss;
  });

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss.current(true);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) dismiss.current(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, rootRef]);
}
