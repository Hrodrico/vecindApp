"use client";

import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";

/** Lo que queda bajo el header fijo al subir a la lista (como `scroll-mt-24`). */
const HEADER_OFFSET = 96;

/**
 * * El `<nav>` del paginador: al elegir otra página, lleva la vista y el foco al inicio de la lista que pagina,
 * * que es el elemento justo antes del paginador. Así quien usa teclado o lector de pantalla oye la lista nueva
 * * y el foco no se pierde si la flecha que tocó desaparece (ej: "Página siguiente" en la última).
 * * Solo cuando la página cambia porque se tocó el paginador: un filtro o una búsqueda nueva no mueve el foco.
 */
export function PaginationNav({ page, children }: { page: number; children: ReactNode }) {
  const navRef = useRef<HTMLElement>(null);
  const requested = useRef<number | null>(null);

  useEffect(() => {
    if (requested.current !== page) return;
    requested.current = null;
    const list = navRef.current?.previousElementSibling;
    if (!(list instanceof HTMLElement)) return;
    // * Si el inicio de la lista quedó arriba (fuera de la vista o bajo el header), se sube hasta él.
    if (list.getBoundingClientRect().top < HEADER_OFFSET) {
      list.style.scrollMarginTop = `${HEADER_OFFSET}px`;
      list.scrollIntoView?.({ block: "start" });
    }
    // * Una lista no se enfoca sola: se le da tabindex -1 (fuera del orden del Tab) para recibir el foco.
    if (!list.hasAttribute("tabindex")) list.setAttribute("tabindex", "-1");
    list.focus({ preventScroll: true });
  }, [page]);

  const remember = (event: MouseEvent<HTMLElement>) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-page]");
    if (target) requested.current = Number(target.dataset.page);
  };

  return (
    <nav
      ref={navRef}
      aria-label="Páginas"
      onClickCapture={remember}
      className="flex flex-wrap items-center justify-center gap-0.5 sm:gap-1"
    >
      {children}
    </nav>
  );
}
