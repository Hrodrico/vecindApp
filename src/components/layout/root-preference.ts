"use client";

import { useSyncExternalStore } from "react";

/**
 * * Preferencias de la barra lateral (lado y compresión): viven en un atributo de <html>, que el script
 * * inicial pone antes de pintar, y en localStorage. Los componentes las leen del atributo.
 */
export function useRootAttribute(attribute: string): string | null {
  return useSyncExternalStore(
    (onChange) => {
      const observer = new MutationObserver(onChange);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: [attribute] });
      return () => observer.disconnect();
    },
    () => document.documentElement.getAttribute(attribute),
    () => null,
  );
}

/** Cambia la preferencia en <html> y la recuerda en este navegador; `null` vuelve a la de siempre. */
export function setRootPreference(attribute: string, storageKey: string, value: string | null) {
  const root = document.documentElement;
  if (value === null) root.removeAttribute(attribute);
  else root.setAttribute(attribute, value);
  try {
    if (value === null) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, value);
  } catch {
    // ! Sin almacenamiento (modo privado): el cambio vale solo para esta visita.
  }
}
