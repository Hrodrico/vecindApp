"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { notify } from "@/components/ui/notify";

type Props = {
  /** Nombre de la cookie con el aviso de un solo uso (ver lib/flash.ts). */
  cookie: string;
};

/**
 * Muestra el aviso que dejó una acción antes de redirigir (ej: "Publicación borrada.") al llegar a la
 * página nueva, y lo borra para que no vuelva a salir.
 */
export function FlashToast({ cookie }: Props) {
  const pathname = usePathname();

  useEffect(() => {
    const entry = document.cookie.split("; ").find((part) => part.startsWith(`${cookie}=`));
    if (!entry) return;
    document.cookie = `${cookie}=; Max-Age=0; path=/`;
    const message = decodeURIComponent(entry.slice(cookie.length + 1));
    if (message) notify.success(message);
  }, [pathname, cookie]);

  return null;
}
