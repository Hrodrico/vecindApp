"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { CloseIcon } from "@/components/ui/icons";

type Props = {
  /** Clave del aviso en sessionStorage: ocultarlo dura hasta cerrar la pestaña o el navegador. */
  storageKey: string;
  /** Nombre accesible del botón de cerrar, ej: "Ocultar aviso del correo del comité". */
  dismissLabel: string;
  children: ReactNode;
};

const PREFIX = "aviso-oculto:";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function isDismissed(key: string): boolean {
  try {
    return sessionStorage.getItem(PREFIX + key) === "1";
  } catch {
    // * Sin sessionStorage (ej: navegación privada estricta): el aviso siempre se muestra.
    return false;
  }
}

/**
 * Aviso que la persona puede ocultar con una X. Se oculta solo en esta sesión del navegador: al volver a
 * abrir la app reaparece si el problema sigue. Lo decide el servidor: si ya no hay nada que avisar, no se
 * renderiza.
 */
export function DismissibleNotice({ storageKey, dismissLabel, children }: Props) {
  // * En el servidor siempre visible; en el navegador, según lo que la persona ocultó.
  const dismissed = useSyncExternalStore(
    subscribe,
    () => isDismissed(storageKey),
    () => false,
  );
  if (dismissed) return null;

  const dismiss = () => {
    try {
      sessionStorage.setItem(PREFIX + storageKey, "1");
    } catch {
      return;
    }
    listeners.forEach((listener) => listener());
  };

  return (
    <div role="status" className="flex items-start gap-3 rounded-2xl border border-danger bg-background p-4">
      <div className="min-w-0 flex-1 text-sm">{children}</div>
      <button
        type="button"
        onClick={dismiss}
        aria-label={dismissLabel}
        className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition hover:text-foreground"
      >
        <CloseIcon className="h-5 w-5" />
      </button>
    </div>
  );
}
