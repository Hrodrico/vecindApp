"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * * Vuelve a armar su contenido cada vez que la página se muestra de nuevo. Next.js guarda oculta la página que se deja
 * * (con su estado) y al volver la muestra tal cual: un formulario que debe partir lleno (ej: un aviso rápido) quedaría
 * * con lo que se escribió la vez anterior. Al ocultarse, React desmonta los efectos; al mostrarse, los vuelve a montar.
 */
export function RemountOnShow({ children }: { children: ReactNode }) {
  const [round, setRound] = useState(0);
  const mounted = useRef(false);
  useEffect(() => {
    // * El primer montaje ya parte de cero; los siguientes son vueltas a la página.
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    setRound((current) => current + 1);
  }, []);
  return <Fragment key={round}>{children}</Fragment>;
}
