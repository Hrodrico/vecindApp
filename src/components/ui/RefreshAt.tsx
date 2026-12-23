"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Un segundo después del cambio, para que el servidor ya lo vea con su propia hora. */
const MARGIN_MS = 1_000;
/** setTimeout no acepta más de ~24,8 días: más allá se dispara de inmediato. */
const MAX_DELAY_MS = 2 ** 31 - 1;

/**
 * Cuánto esperar hasta la próxima lectura: el momento más cercano de `at` que aún no llega (en cualquier orden) o, si es antes, `everyMs`.
 * undefined si no hay nada que esperar.
 */
export function refreshDelay(at: string[], now: number, everyMs?: number): number | undefined {
  const delays = at
    .map((iso) => new Date(iso).getTime() - now)
    .filter((left) => left > 0)
    .map((left) => left + MARGIN_MS);
  if (everyMs !== undefined) delays.push(everyMs);
  return delays.length ? Math.min(...delays, MAX_DELAY_MS) : undefined;
}

type Props = {
  /** Momentos (ISO) en que cambia lo que muestra la página, ej: el inicio y el término de cada reserva. */
  at: string[];
  /** Además, cada cuánto volver a leerla, para ver lo que hicieron otros (ej: una reserva nueva). */
  everyMs?: number;
};

/**
 * Vuelve a leer la página cuando la hora cambia lo que muestra: un estacionamiento que se ocupa a las 18:00, una
 * visita que se pasa del plazo. La caseta deja la página abierta todo el turno y, sin esto, seguiría mostrando la
 * hora en que la cargó. Lo escrito en un formulario no se pierde.
 */
export function RefreshAt({ at, everyMs }: Props) {
  const router = useRouter();
  // * Las fechas llegan como un arreglo nuevo en cada render: se comparan por su texto.
  const key = at.join(",");
  // * Cada lectura programa la siguiente, aunque la página vuelva con las mismas fechas.
  const [round, setRound] = useState(0);

  useEffect(() => {
    const delay = refreshDelay(key ? key.split(",") : [], Date.now(), everyMs);
    if (delay === undefined) return;
    const timer = setTimeout(() => {
      router.refresh();
      setRound((value) => value + 1);
    }, delay);
    return () => clearTimeout(timer);
  }, [key, everyMs, round, router]);

  return null;
}
