"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ActionForm } from "@/components/ui/ActionForm";
import type { ResultAction } from "@/components/ui/action-result";
import { BellIcon } from "@/components/ui/icons";
import { useDismiss } from "@/components/ui/useDismiss";
import { NotificationList, type NotificationItem } from "@/components/notifications/NotificationList";

type Props = {
  /** Página con todas las notificaciones. */
  href: string;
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
export function NotificationBell({ href, badge, label, items, openAction, markAllAction }: Props) {
  const details = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  // * Se cierra con Esc o al tocar fuera, como los demás menús.
  useDismiss(open, details, (byKey) => {
    details.current?.removeAttribute("open");
    if (byKey) details.current?.querySelector("summary")?.focus();
  });
  const close = () => details.current?.removeAttribute("open");

  return (
    <details ref={details} onToggle={(e) => setOpen(e.currentTarget.open)} className="sm:relative">
      <summary
        aria-label={label}
        className="relative flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-full text-foreground transition hover:bg-surface [&::-webkit-details-marker]:hidden"
      >
        <BellIcon className="h-5 w-5" />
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
        <div className="flex items-center justify-between gap-2 px-3 py-1">
          <p className="font-semibold">Notificaciones</p>
          {items.length > 0 && (
            <ActionForm action={markAllAction}>
              <button
                type="submit"
                className="min-h-11 px-1 text-sm font-semibold text-primary underline-offset-4 hover:underline disabled:opacity-50"
              >
                Marcar todas como leídas
              </button>
            </ActionForm>
          )}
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
