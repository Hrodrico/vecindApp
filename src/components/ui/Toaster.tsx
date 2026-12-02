"use client";

import { Toaster as SonnerToaster } from "sonner";
import { AlertCircleIcon, CheckCircleIcon, CloseIcon } from "@/components/ui/icons";

/**
 * Donde aparecen las notificaciones (`notify`), una sola vez en el layout raíz. Con los tokens del tema
 * (se ven bien en claro, oscuro y con la paleta de cualquier condominio) y abajo al centro, a mano del
 * pulgar y sobre el indicador de inicio del iPhone. Se cierran solas, con la X o deslizándolas.
 */
export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-center"
      containerAriaLabel="Notificaciones"
      closeButton
      offset={{ bottom: "calc(1rem + env(safe-area-inset-bottom))" }}
      mobileOffset={{ bottom: "calc(1rem + env(safe-area-inset-bottom))" }}
      icons={{
        success: <CheckCircleIcon className="h-5 w-5 text-primary" />,
        error: <AlertCircleIcon className="h-5 w-5 text-danger" />,
        close: <CloseIcon className="h-4 w-4" />,
      }}
      toastOptions={{
        unstyled: true,
        closeButtonAriaLabel: "Cerrar notificación",
        classNames: {
          toast:
            "flex w-full items-start gap-3 rounded-2xl border border-border bg-background p-4 pr-10 text-sm font-semibold text-foreground shadow-lg",
          success: "border-primary",
          error: "border-danger",
          icon: "mt-0.5 shrink-0",
          content: "min-w-0 flex-1",
          closeButton:
            "absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full text-muted transition hover:bg-surface hover:text-foreground",
        },
      }}
    />
  );
}
