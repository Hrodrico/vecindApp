"use client";

import { NAV_COLLAPSED_STORAGE_KEY } from "@/lib/navigation";
import { MenuIcon } from "@/components/ui/icons";
import { Tooltip } from "@/components/ui/Tooltip";
import { setRootPreference, useRootAttribute } from "./root-preference";

type Props = {
  /** Id de la barra lateral que comprime. */
  controls: string;
};

/**
 * Botón ☰ del header en computador: comprime la barra lateral a solo íconos para ganar espacio, o la
 * vuelve a mostrar completa. Queda junto a la barra (a la izquierda o a la derecha) y se recuerda.
 */
export function NavCollapseToggle({ controls }: Props) {
  const collapsed = useRootAttribute("data-nav-collapsed") === "true";
  // * Nombre fijo y el estado en aria-expanded (cambiar ambos se lee doble); el globo dice qué hará.
  const hint = collapsed ? "Expandir menú" : "Comprimir menú";

  return (
    <Tooltip label={hint} describes>
      <button
        type="button"
        aria-controls={controls}
        aria-expanded={!collapsed}
        aria-label="Menú lateral"
        onClick={() => setRootPreference("data-nav-collapsed", NAV_COLLAPSED_STORAGE_KEY, collapsed ? null : "true")}
        className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full text-foreground/80 transition hover:bg-accent/25 in-data-[nav-side=right]:order-last lg:inline-flex"
      >
        <MenuIcon className="h-5 w-5" />
      </button>
    </Tooltip>
  );
}
