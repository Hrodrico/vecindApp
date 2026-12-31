"use client";

import type { ReactNode } from "react";
import type { PanelId } from "@/lib/collapsible-panels";
import { ChevronDownIcon } from "@/components/ui/icons";
import { useRememberedPanel } from "./useRememberedPanel";
import styles from "./CollapsiblePanel.module.css";

type Props = {
  id: PanelId;
  title: string;
  /** Qué hay dentro, para saberlo aunque esté cerrado (ej: las secciones de un grupo de Administración). */
  description?: string;
  /** `group`: título grande (grupos de Administración). `section`: una sección de la página (Registrar ingreso). */
  size?: "group" | "section";
  /** Ícono del tema de la tarjeta, en un círculo junto al título (ej: el del módulo en Indicadores). */
  icon?: ReactNode;
  children: ReactNode;
};

/**
 * * Tarjeta que parte abierta y se contrae con un chevron, para lo que se usa a diario pero a veces estorba
 * * (los grupos de Administración, "Registrar ingreso" en Visitas). Este navegador recuerda cuáles quedaron
 * * cerrados (como el lado de la barra lateral). Lo ocasional ("+ Agregar conserje") va en `AddDisclosure`.
 */
export function CollapsiblePanel({ id, title, description, size = "group", icon, children }: Props) {
  const details = useRememberedPanel(id);
  const group = size === "group";

  return (
    <section aria-labelledby={id} data-panel={id} className={styles.panel}>
      <details {...details} className="group/panel rounded-3xl bg-surface">
        <summary
          className={`flex cursor-pointer list-none items-center justify-between gap-3 rounded-3xl p-4 sm:px-6 [&::-webkit-details-marker]:hidden ${group ? "min-h-16" : "min-h-14"}`}
        >
          <span className="flex min-w-0 items-center gap-3">
            {icon && (
              <span
                aria-hidden
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary [&>svg]:size-5"
              >
                {icon}
              </span>
            )}
            <span className="min-w-0">
              <h2 id={id} className={group ? "text-xl font-bold tracking-tight" : "text-lg font-semibold"}>
                {title}
              </h2>
              {description && <span className="block text-sm text-muted">{description}</span>}
            </span>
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
