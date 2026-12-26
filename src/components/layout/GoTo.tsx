"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

type Props = {
  href: string;
  /** Lo que se ve mientras tanto (ej: el esqueleto de la página). */
  children?: ReactNode;
};

/**
 * Lleva a otra pantalla una sola vez, para una página que a veces redirige y a veces no (ej: el inicio de la caseta,
 * según haya alguien de turno).
 * ! No usar redirect() en esas páginas: Next conserva oculta la página que redirigió y, al volver a ella, repite la
 * ! redirección guardada antes de leer lo nuevo ("Seguir sin identificarme" devolvía al turno). Con `key` distinta en
 * ! cada petición, una redirección nueva sí se ejecuta.
 */
export function GoTo({ href, children }: Props) {
  const router = useRouter();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    router.replace(href);
  }, [href, router]);
  return children;
}
