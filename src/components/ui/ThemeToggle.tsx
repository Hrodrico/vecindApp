"use client";

import { useEffect, useId, useSyncExternalStore } from "react";
import { THEME_STORAGE_KEY } from "@/lib/theme";
import { MoonIcon, SunIcon } from "./icons";

const SYSTEM_DARK = "(prefers-color-scheme: dark)";

// El tema vive en la clase .dark de <html> (la pone el script inicial): se lee de ahí.
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}
const isDarkNow = () => document.documentElement.classList.contains("dark");
const isDarkOnServer = () => false;

function applyTheme(dark: boolean) {
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
}

function readStored() {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Interruptor "Modo oscuro" para el menú de la cuenta (o el panel "Demo"): alterna entre modo claro y
 * oscuro y recuerda la elección.
 */
export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, isDarkNow, isDarkOnServer);
  const labelId = useId();

  // Sin elección guardada, el sitio sigue al sistema también si cambia con la página abierta.
  useEffect(() => {
    const media = matchMedia(SYSTEM_DARK);
    const onSystemChange = (event: MediaQueryListEvent) => {
      if (!readStored()) applyTheme(event.matches);
    };
    // Si el tema cambia en otra pestaña, esta lo sigue (sin valor guardado, vuelve al sistema).
    const onStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
      const stored = readStored();
      applyTheme(stored ? stored === "dark" : media.matches);
    };
    media.addEventListener("change", onSystemChange);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", onSystemChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  function toggle() {
    const next = !dark;
    applyTheme(next);
    try {
      // Si la elección coincide con el sistema se borra: así el sitio vuelve a seguirlo
      // (ej. el modo automático que cambia de claro a oscuro según la hora).
      if (next === matchMedia(SYSTEM_DARK).matches) localStorage.removeItem(THEME_STORAGE_KEY);
      else localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
    } catch {
      // Sin almacenamiento (modo privado): el cambio vale solo para esta visita.
    }
  }

  return (
    <div className="flex min-h-11 w-full items-center justify-between gap-3 text-sm font-medium">
      {/* * El ícono del interruptor dice el modo actual (sol: claro; luna: oscuro) y el texto, si está activado. */}
      <span id={labelId} className="text-left">
        Modo oscuro
        <span aria-hidden className="block text-xs font-normal text-muted">
          <span className="dark:hidden">Desactivado</span>
          <span className="hidden dark:inline">Activado</span>
        </span>
      </span>
      {/* * Solo el interruptor cambia el modo: tocar el nombre no hace nada (evita cambios sin querer). */}
      <button
        type="button"
        role="switch"
        aria-checked={dark}
        aria-labelledby={labelId}
        onClick={toggle}
        className="flex min-h-11 shrink-0 items-center rounded-full"
      >
        {/* * El interruptor se pinta con la variante dark (CSS): así coincide desde el primer pintado. */}
        <span
          aria-hidden
          className="relative inline-flex h-7 w-12 items-center rounded-full border border-control bg-surface transition dark:border-primary dark:bg-primary"
        >
          <span className="flex h-5 w-5 translate-x-1 items-center justify-center rounded-full bg-muted text-background shadow transition-transform motion-reduce:transition-none dark:translate-x-6 dark:bg-primary-foreground dark:text-primary forced-colors:bg-[CanvasText]">
            <SunIcon className="h-3.5 w-3.5 dark:hidden" />
            <MoonIcon className="hidden h-3.5 w-3.5 dark:block" />
          </span>
        </span>
      </button>
    </div>
  );
}
