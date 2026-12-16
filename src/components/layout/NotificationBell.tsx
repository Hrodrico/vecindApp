"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ResultAction } from "@/components/ui/action-result";
import { BellIcon } from "@/components/ui/icons";
import { useDismiss } from "@/components/ui/useDismiss";
import { MarkAllReadButton } from "@/components/notifications/MarkAllReadButton";
import { NotificationList, type NotificationItem } from "@/components/notifications/NotificationList";
import styles from "./NotificationBell.module.css";

/** Cuántas no leídas había la última vez, para balancear la campana solo cuando llega una nueva. */
const SEEN_KEY = "bell_unread";

type Props = {
  /** Página con todas las notificaciones. */
  href: string;
  /** Cuántas faltan por leer: con alguna, la campana se rellena y, si subió, se balancea una vez. */
  unread: number;
  /** Globo con las no leídas ("9+" desde 10); null si no hay. */
  badge: string | null;
  /** Nombre accesible, ej: "Notificaciones, 3 sin leer". */
  label: string;
  /** Las no leídas más recientes (hasta 5), para leerlas rápido sin entrar a la página. */
  items: NotificationItem[];
  /** Server Action que recibe el `id`: la marca como leída y lleva a lo que avisa. */
  openAction: (formData: FormData) => Promise<void>;
  markAllAction: ResultAction;
};

/**
 * Campana del header, junto a la cuenta: muestra cuántas faltan por leer y, al tocarla, una ventana con las no
 * leídas más recientes, "Marcar todas como leídas" y "Ver todas". Es un `<details>`, como el menú de la cuenta:
 * se abre también sin JavaScript.
 */
export function NotificationBell({ href, unread, badge, label, items, openAction, markAllAction }: Props) {
  const details = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  const icon = useRef<SVGSVGElement>(null);
  /**
   * * Se balancea si hay más no leídas que la última vez (también tras recargar: se recuerda en la pestaña), no en
   * * cada página: llama la atención solo cuando hay algo nuevo.
   */
  useEffect(() => {
    let seen = 0;
    try {
      seen = Number(sessionStorage.getItem(SEEN_KEY) ?? 0);
      sessionStorage.setItem(SEEN_KEY, String(unread));
    } catch {
      // * Sin sessionStorage (modo privado estricto), se compara solo con 0.
    }
    // * Se marca en el DOM y no en el estado: es solo la animación y no cambia nada más de la campana.
    if (unread > seen) icon.current?.setAttribute("data-ringing", "true");
  }, [unread]);
  // * Se cierra con Esc o al tocar fuera, como los demás menús.
  useDismiss(open, details, (byKey) => {
    details.current?.removeAttribute("open");
    if (byKey) details.current?.querySelector("summary")?.focus();
  });
  const close = () => details.current?.removeAttribute("open");

  return (
    <details ref={details} onToggle={(e) => setOpen(e.currentTarget.open)} className="group/menu sm:relative">
      <summary
        aria-label={label}
        className="relative flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-full text-foreground transition group-open/menu:bg-primary/12 group-open/menu:text-primary hover:bg-surface [&::-webkit-details-marker]:hidden"
      >
        <BellIcon
          ref={icon}
          className={`h-5 w-5 ${styles.bell} ${unread > 0 ? "text-primary" : ""}`}
          fill={unread > 0 ? "currentColor" : "none"}
          onAnimationEnd={(event) => event.currentTarget.removeAttribute("data-ringing")}
        />
        {badge && (
          <span
            aria-hidden
            className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[0.6875rem] leading-none font-bold text-primary-foreground ring-2 ring-background"
          >
            {badge}
          </span>
        )}
      </summary>
      {/* * En el celular, a lo ancho bajo el header (desde la campana no cabe); en computador, bajo la campana. */}
      <div
        role="group"
        aria-label="Notificaciones sin leer"
        className="absolute inset-x-3 top-full z-40 mt-2 max-h-[75dvh] overflow-y-auto rounded-2xl border border-border bg-background p-2 shadow-lg sm:inset-x-auto sm:right-0 sm:w-96"
      >
        <div className="mb-2 flex items-center justify-between gap-2 pl-3">
          <p className="font-semibold">Notificaciones</p>
          {items.length > 0 && <MarkAllReadButton action={markAllAction} />}
        </div>
        <NotificationList
          items={items}
          openAction={openAction}
          variant="compact"
          label="Últimas sin leer"
          onOpen={close}
          empty={
            <p className="px-3 py-4 text-center text-sm text-muted">Estás al día: no tienes notificaciones sin leer.</p>
          }
        />
        <div className="mt-1 border-t border-border pt-1 text-center">
          <Link
            href={href}
            onClick={close}
            className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-primary underline-offset-4 hover:underline"
          >
            Ver todas
          </Link>
        </div>
      </div>
    </details>
  );
}
