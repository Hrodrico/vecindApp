"use client";

import type { ReactNode } from "react";
import { CloseIcon } from "@/components/ui/icons";
import { useDismissed } from "@/components/ui/useDismissed";

type Props = {
  /** Clave del aviso en sessionStorage: ocultarlo dura hasta cerrar la pestaña o el navegador. */
  storageKey: string;
  /** Nombre accesible del botón de cerrar, ej: "Ocultar aviso del correo del comité". */
  dismissLabel: string;
  children: ReactNode;
};

/**
 * Aviso que la persona puede ocultar con una X. Se oculta solo en esta sesión del navegador: al volver a
 * abrir la app reaparece si el problema sigue. Lo decide el servidor: si ya no hay nada que avisar, no se
 * renderiza.
 */
export function DismissibleNotice({ storageKey, dismissLabel, children }: Props) {
  // * Sin saberlo (en el servidor, sin sessionStorage) se muestra.
  const { dismissed, dismiss } = useDismissed("session", `aviso-oculto:${storageKey}`, false);
  if (dismissed) return null;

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
