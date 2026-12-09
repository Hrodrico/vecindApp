"use client";

import { useEffect, useRef, type ReactNode } from "react";
import {
  PANEL_CLOSED_ATTRIBUTE,
  PANEL_CLOSED_STORAGE_KEY,
  closedPanels,
  withPanel,
  type PanelId,
} from "@/lib/collapsible-panels";
import { setRootPreference, useRootAttribute } from "@/components/layout/root-preference";
import { ChevronDownIcon } from "@/components/ui/icons";
import styles from "./CollapsiblePanel.module.css";

type Props = {
  id: PanelId;
  title: string;
  /** Qué hay dentro, para saberlo aunque esté cerrado (ej: las secciones de un grupo de Administración). */
  description?: string;
  /** `group`: título grande (grupos de Administración). `section`: una sección de la página (Registrar ingreso). */
  size?: "group" | "section";
  children: ReactNode;
};

/**
 * * Tarjeta que parte abierta y se contrae con un chevron, para lo que se usa a diario pero a veces estorba
 * * (los grupos de Administración, "Registrar ingreso" en Visitas). Este navegador recuerda cuáles quedaron
 * * cerrados (como el lado de la barra lateral). Lo ocasional ("+ Agregar conserje") va en `AddDisclosure`.
 */
export function CollapsiblePanel({ id, title, description, size = "group", children }: Props) {
  const ref = useRef<HTMLDetailsElement>(null);
  const closed = closedPanels(useRootAttribute(PANEL_CLOSED_ATTRIBUTE)).includes(id);
  const group = size === "group";

  /**
   * ! Si se cerró antes de que cargara React (el servidor siempre lo entrega abierto), el navegador lo cerró
   * ! sin avisar a `onToggle`: se guarda al montar. Abierto de antemano no se mira: el CSS lo tenía oculto.
   */
  useEffect(() => {
    if (ref.current && !ref.current.open) remember(id, true);
  }, [id]);

  return (
    <section aria-labelledby={id} data-panel={id} className={styles.panel}>
      <details
        ref={ref}
        open={!closed}
        onToggle={(event) => {
          if (event.currentTarget.open === closed) remember(id, !event.currentTarget.open);
        }}
        className="group/panel rounded-3xl bg-surface"
      >
        <summary
          className={`flex cursor-pointer list-none items-center justify-between gap-3 rounded-3xl p-4 sm:px-6 [&::-webkit-details-marker]:hidden ${group ? "min-h-16" : "min-h-14"}`}
        >
          <span>
            <h2 id={id} className={group ? "text-xl font-bold tracking-tight" : "text-lg font-semibold"}>
              {title}
            </h2>
            {description && <span className="block text-sm text-muted">{description}</span>}
          </span>
          {/* * Cerrado, el chevron mira hacia abajo; abierto, gira hacia arriba. */}
          <ChevronDownIcon
            aria-hidden
            className={`${styles.chevron} h-6 w-6 shrink-0 transition-transform duration-200 group-open/panel:rotate-180 motion-reduce:transition-none`}
          />
        </summary>
        <div className={`${styles.body} px-4 pb-6 sm:px-6 ${group ? "space-y-8" : "space-y-3"}`}>{children}</div>
      </details>
    </section>
  );
}

/** Guarda el panel como cerrado o abierto; lee el atributo al momento, no el de este render. */
function remember(id: PanelId, closed: boolean) {
  const current = document.documentElement.getAttribute(PANEL_CLOSED_ATTRIBUTE);
  if (closedPanels(current).includes(id) === closed) return;
  setRootPreference(PANEL_CLOSED_ATTRIBUTE, PANEL_CLOSED_STORAGE_KEY, withPanel(current, id, closed));
}
