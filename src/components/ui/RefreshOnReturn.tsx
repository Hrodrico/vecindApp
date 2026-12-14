"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/** No más de una vez por minuto, aunque se cambie de aplicación muy seguido. */
const MIN_INTERVAL_MS = 60_000;

/**
 * Vuelve a leer los datos de la página al volver a ella. La caseta la deja abierta todo el turno: sin esto no vería
 * lo que los vecinos hicieron mientras tanto. Lo que esté escrito en un formulario no se pierde.
 */
export function RefreshOnReturn() {
  const router = useRouter();
  const last = useRef(0);
  useEffect(() => {
    last.current = Date.now();
    const onChange = () => {
      if (document.visibilityState !== "visible" || Date.now() - last.current < MIN_INTERVAL_MS) return;
      last.current = Date.now();
      router.refresh();
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [router]);
  return null;
}
