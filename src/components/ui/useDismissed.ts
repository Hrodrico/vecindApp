"use client";

import { useSyncExternalStore } from "react";
import { keepFocus } from "./keep-focus";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Un aviso que se oculta con una X y no vuelve: "session", hasta cerrar el navegador; "local", nunca en ese equipo. */
const storages = { session: () => sessionStorage, local: () => localStorage };

/**
 * Si la persona ocultó un aviso en este navegador, y cómo ocultarlo.
 *
 * @param unknown lo que se responde si no se puede saber: en el servidor o sin almacenamiento (ej: navegación privada
 * estricta).
 */
export function useDismissed(where: keyof typeof storages, key: string, unknown: boolean) {
  const read = () => {
    try {
      return storages[where]().getItem(key) === "1";
    } catch {
      return unknown;
    }
  };
  const dismissed = useSyncExternalStore(subscribe, read, () => unknown);
  const dismiss = () => {
    // * El aviso se va con su botón: el foco queda en la sección donde estaba.
    const restoreFocus = keepFocus();
    try {
      storages[where]().setItem(key, "1");
    } catch {
      return;
    }
    listeners.forEach((listener) => listener());
    restoreFocus();
  };
  return { dismissed, dismiss };
}
