"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

/** Cuánto tarda en deslizarse a su nuevo lugar y cuánto dura el resaltado del que se movió. */
const MOVE_MS = 300;
const HIGHLIGHT_MS = 1200;

/**
 * Anima una lista que cambia de orden (subir y bajar): cada elemento con `data-reorder-key` se desliza
 * desde donde estaba a su nuevo lugar, y el que se movió (`highlight`) queda resaltado un momento con el
 * color principal. Así se ve que se movió, sin una notificación. Con movimiento reducido, solo el resaltado.
 * * Mide en cada render (son listas cortas) y compara con el anterior: sirve también cuando el nuevo
 * * orden llega del servidor.
 */
export function useReorderAnimation(listRef: RefObject<HTMLElement | null>, highlight: () => string | null) {
  const positions = useRef(new Map<string, number>());

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const origin = list.getBoundingClientRect().top;
    const moved = highlight();
    const next = new Map<string, number>();
    for (const item of list.querySelectorAll<HTMLElement>(":scope > [data-reorder-key]")) {
      const key = item.dataset.reorderKey ?? "";
      const top = item.getBoundingClientRect().top - origin;
      next.set(key, top);
      const before = positions.current.get(key);
      if (before === undefined || Math.abs(before - top) < 1) continue;
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        item.animate([{ transform: `translateY(${before - top}px)` }, { transform: "none" }], {
          duration: MOVE_MS,
          easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
        });
      }
      if (key === moved) {
        const primary = getComputedStyle(item).getPropertyValue("--color-primary").trim();
        item.animate(
          // * Sombra interior y no fondo: respeta el fondo propio del elemento (al terminar no salta de color).
          [
            { boxShadow: `inset 0 0 0 100vmax color-mix(in srgb, ${primary} 14%, transparent)` },
            { boxShadow: "inset 0 0 0 100vmax transparent" },
          ],
          { duration: HIGHLIGHT_MS, easing: "ease-out" },
        );
      }
    }
    positions.current = next;
  });
}
