"use client";

import { useSyncExternalStore } from "react";
import { NAV_SIDE_STORAGE_KEY, type NavSide } from "@/lib/navigation";

// * El lado vive en `data-nav-side` de <html> (lo pone el script inicial): se lee de ahí.
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-nav-side"] });
  return () => observer.disconnect();
}
const sideNow = (): NavSide => (document.documentElement.dataset.navSide === "right" ? "right" : "left");
const sideOnServer = (): NavSide => "left";

const options: { value: NavSide; label: string }[] = [
  { value: "left", label: "Izquierda" },
  { value: "right", label: "Derecha" },
];

/** Elige a qué lado va la barra de navegación en computador; se recuerda en este navegador. */
export function NavSideToggle() {
  const side = useSyncExternalStore(subscribe, sideNow, sideOnServer);

  function choose(next: NavSide) {
    if (next === "right") document.documentElement.setAttribute("data-nav-side", "right");
    else document.documentElement.removeAttribute("data-nav-side");
    try {
      if (next === "right") localStorage.setItem(NAV_SIDE_STORAGE_KEY, "right");
      else localStorage.removeItem(NAV_SIDE_STORAGE_KEY);
    } catch {
      // ! Sin almacenamiento (modo privado): el cambio vale solo para esta visita.
    }
  }

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Menú en computador</legend>
      <div className="flex max-w-sm gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-full border border-border px-4 text-sm font-semibold transition has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-2 has-focus-visible:outline-primary"
          >
            <input
              type="radio"
              name="nav-side"
              value={option.value}
              checked={side === option.value}
              onChange={() => choose(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
