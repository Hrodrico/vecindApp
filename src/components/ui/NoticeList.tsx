"use client";

import type { ReactNode } from "react";
import type { PanelId } from "@/lib/collapsible-panels";
import { ChevronDownIcon } from "./icons";
import { RichText } from "./RichText";
import { useRememberedPanel } from "./useRememberedPanel";
import styles from "./CollapsiblePanel.module.css";

export type NoticeItem = {
  id: string;
  title: string;
  message: string;
  /** Ícono decorativo con su tamaño (ej: `<CardIcon className="h-5 w-5" />`). */
  icon?: ReactNode;
};

type Props = {
  /** Título del bloque; también nombra la región para lectores de pantalla. */
  title: string;
  items: NoticeItem[];
  /**
   * Con un id, el bloque se pliega con un chevron: parte abierto y este navegador lo recuerda cerrado (ej: las
   * normas del estacionamiento, que se leen la primera vez y después estorban en cada reserva).
   */
  panelId?: PanelId;
};

/** Avisos que el vecino debe leer antes de actuar (ej: normas del estacionamiento). */
export function NoticeList({ title, items, panelId }: Props) {
  if (items.length === 0) return null;

  const list = (
    <ul className="mt-3 space-y-3">
      {items.map((item) => (
        <li key={item.id} className="flex gap-3">
          {item.icon && (
            <span
              aria-hidden
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
            >
              {item.icon}
            </span>
          )}
          <div className="min-w-0 text-sm">
            <p className="font-semibold">{item.title}</p>
            <RichText text={item.message} className="text-foreground/85" />
          </div>
        </li>
      ))}
    </ul>
  );

  return (
    <aside aria-label={title} className="rounded-2xl border border-accent bg-accent/15 p-4">
      {panelId ? (
        <CollapsibleNotices id={panelId} title={title} count={items.length}>
          {list}
        </CollapsibleNotices>
      ) : (
        <>
          <p className="text-sm font-semibold text-accent-text">{title}</p>
          {list}
        </>
      )}
    </aside>
  );
}

function CollapsibleNotices({
  id,
  title,
  count,
  children,
}: {
  id: PanelId;
  title: string;
  count: number;
  children: ReactNode;
}) {
  const details = useRememberedPanel(id);
  return (
    <div data-panel={id} className={styles.panel}>
      <details {...details} className="group/notices">
        <summary className="-m-2 flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl p-2 [&::-webkit-details-marker]:hidden">
          <span className="text-sm font-semibold text-accent-text">
            {title} {/* * Cerrado, dice cuántas normas hay: que se note que siguen ahí. */}
            <span className="font-normal text-foreground/85">
              ({count} {count === 1 ? "norma" : "normas"})
            </span>
          </span>
          <ChevronDownIcon
            aria-hidden
            className={`${styles.chevron} h-5 w-5 shrink-0 text-accent-text transition-transform duration-200 group-open/notices:rotate-180 motion-reduce:transition-none`}
          />
        </summary>
        <div className={styles.body}>{children}</div>
      </details>
    </div>
  );
}
