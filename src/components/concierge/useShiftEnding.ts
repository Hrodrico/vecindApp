"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { shiftEndingSoon } from "@/lib/concierges";

/**
 * Si el turno de la caseta está por terminar (desde 5 minutos antes del cambio, para avisar a qué hora termina).
 * Al llegar la hora recarga, para mostrar que el turno se cerró.
 */
export function useShiftEnding(endsAt: string | undefined): boolean {
  const router = useRouter();
  const [soon, setSoon] = useState(false);

  useEffect(() => {
    if (!endsAt) return;
    const end = new Date(endsAt);
    const check = () => {
      const now = new Date();
      setSoon(shiftEndingSoon(now, end));
      if (now >= end) router.refresh();
    };
    check();
    const timer = setInterval(check, 15_000);
    return () => clearInterval(timer);
  }, [endsAt, router]);

  return soon;
}
