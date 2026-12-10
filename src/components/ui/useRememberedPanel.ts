"use client";

import { useEffect, useRef, type SyntheticEvent } from "react";
import {
  PANEL_CLOSED_ATTRIBUTE,
  PANEL_CLOSED_STORAGE_KEY,
  closedPanels,
  withPanel,
  type PanelId,
} from "@/lib/collapsible-panels";
import { setRootPreference, useRootAttribute } from "@/components/layout/root-preference";

/**
 * * Un `<details>` que este navegador recuerda cerrado (ver `lib/collapsible-panels.ts`): `CollapsiblePanel` y las
 * * normas de "Antes de reservar". Devuelve lo que va en el `<details>`.
 */
export function useRememberedPanel(id: PanelId) {
  const ref = useRef<HTMLDetailsElement>(null);
  const closed = closedPanels(useRootAttribute(PANEL_CLOSED_ATTRIBUTE)).includes(id);

  /**
   * ! Si se cerró antes de que cargara React (el servidor siempre lo entrega abierto), el navegador lo cerró
   * ! sin avisar a `onToggle`: se guarda al montar. Abierto de antemano no se mira: el CSS lo tenía oculto.
   */
  useEffect(() => {
    if (ref.current && !ref.current.open) remember(id, true);
  }, [id]);

  return {
    ref,
    open: !closed,
    onToggle: (event: SyntheticEvent<HTMLDetailsElement>) => {
      if (event.currentTarget.open === closed) remember(id, !event.currentTarget.open);
    },
  };
}

/** Guarda el panel como cerrado o abierto; lee el atributo al momento, no el de este render. */
function remember(id: PanelId, closed: boolean) {
  const current = document.documentElement.getAttribute(PANEL_CLOSED_ATTRIBUTE);
  if (closedPanels(current).includes(id) === closed) return;
  setRootPreference(PANEL_CLOSED_ATTRIBUTE, PANEL_CLOSED_STORAGE_KEY, withPanel(current, id, closed));
}
