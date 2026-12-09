"use client";

import { useEffect, useRef, type ReactNode } from "react";
import {
  ADMIN_CLOSED_ATTRIBUTE,
  ADMIN_CLOSED_STORAGE_KEY,
  closedAdminGroups,
  withAdminGroup,
} from "@/lib/admin-groups";
import type { AdminGroupId } from "@/lib/admin-groups";
import { setRootPreference, useRootAttribute } from "@/components/layout/root-preference";
import { ChevronDownIcon } from "@/components/ui/icons";
import styles from "./AdminGroup.module.css";

type Props = {
  id: AdminGroupId;
  title: string;
  /** Las secciones que tiene, para saber qué hay dentro aunque esté cerrado. */
  sections: string[];
  children: ReactNode;
};

/**
 * * Grupo de Administración ("Día a día", "Configuración") en una tarjeta que se contrae para pasar rápido
 * * al otro. Este navegador recuerda cuáles quedaron cerrados (como el lado de la barra lateral).
 */
export function AdminGroup({ id, title, sections, children }: Props) {
  const ref = useRef<HTMLDetailsElement>(null);
  const closed = closedAdminGroups(useRootAttribute(ADMIN_CLOSED_ATTRIBUTE)).includes(id);

  /**
   * ! Si se cerró antes de que cargara React (el servidor siempre lo entrega abierto), el navegador lo cerró
   * ! sin avisar a `onToggle`: se guarda al montar. Abierto de antemano no se mira: el CSS lo tenía oculto.
   */
  useEffect(() => {
    if (ref.current && !ref.current.open) remember(id, true);
  }, [id]);

  return (
    <section aria-labelledby={id} data-group={id} className={styles.group}>
      <details
        ref={ref}
        open={!closed}
        onToggle={(event) => {
          if (event.currentTarget.open === closed) remember(id, !event.currentTarget.open);
        }}
        className="group/admin rounded-3xl bg-surface"
      >
        <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 rounded-3xl p-4 sm:px-6 [&::-webkit-details-marker]:hidden">
          <span>
            <h2 id={id} className="text-xl font-bold tracking-tight">
              {title}
            </h2>
            <span className="block text-sm text-muted">{sections.join(" · ")}</span>
          </span>
          {/* * Cerrado, el chevron mira hacia abajo; abierto, gira hacia arriba. */}
          <ChevronDownIcon
            aria-hidden
            className={`${styles.chevron} h-6 w-6 shrink-0 transition-transform duration-200 group-open/admin:rotate-180 motion-reduce:transition-none`}
          />
        </summary>
        <div className={`${styles.body} space-y-8 px-4 pb-6 sm:px-6`}>{children}</div>
      </details>
    </section>
  );
}

/** Guarda el grupo como cerrado o abierto; lee el atributo al momento, no el de este render. */
function remember(id: AdminGroupId, closed: boolean) {
  const current = document.documentElement.getAttribute(ADMIN_CLOSED_ATTRIBUTE);
  if (closedAdminGroups(current).includes(id) === closed) return;
  setRootPreference(ADMIN_CLOSED_ATTRIBUTE, ADMIN_CLOSED_STORAGE_KEY, withAdminGroup(current, id, closed));
}
