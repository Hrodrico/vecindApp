"use client";

import type { CSSProperties } from "react";
import { Toaster as SonnerToaster } from "sonner";
import { CheckCircleIcon, CloseIcon, WarningCircleFillIcon } from "@/components/ui/icons";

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
      // * Más ancho que el de Sonner (356 px) en escritorio: los avisos caben en una línea. En el celular ocupa
      // * el ancho de la pantalla menos los márgenes.
      style={{ "--width": "26rem" } as CSSProperties}
      closeButton
      offset={{ bottom: "calc(1rem + env(safe-area-inset-bottom))" }}
      mobileOffset={{ bottom: "calc(1rem + env(safe-area-inset-bottom))" }}
      icons={{
        success: <CheckCircleIcon className="h-5 w-5 text-primary" />,
        error: <WarningCircleFillIcon className="h-5 w-5 text-danger" />,
        close: <CloseIcon className="h-4 w-4" />,
      }}
      toastOptions={{
        unstyled: true,
        closeButtonAriaLabel: "Cerrar notificación",
        classNames: {
          toast:
            "flex w-full items-center gap-3 rounded-2xl border border-border bg-background py-3 pr-11 pl-4 text-sm font-semibold text-foreground shadow-lg",
          success: "border-primary",
          // * El error en rojo, como junto a los formularios (FormMessage).
          error: "border-danger text-danger",
          icon: "shrink-0",
          content: "min-w-0 flex-1",
          // * Si no cabe en una línea, corta parejo (sin una palabra sola abajo).
          title: "leading-snug text-pretty",
          closeButton:
            "absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted transition hover:bg-surface hover:text-foreground",
        },
      }}
    />
  );
}
