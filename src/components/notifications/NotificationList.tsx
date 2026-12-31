import type { ReactNode } from "react";
import { ChevronRightIcon } from "@/components/ui/icons";

export type NotificationItem = {
  id: string;
  title: string;
  body: string;
  /** A dónde lleva; null si solo se marca como leída. */
  href: string | null;
  /** "09/12/2026". */
  dateLabel: string;
  /** ISO, para <time>. */
  dateTime: string;
  unread: boolean;
};

type Props = {
  items: NotificationItem[];
  /** Server Action que recibe el `id`: marca la notificación como leída y lleva a lo que avisa. */
  openAction: (formData: FormData) => Promise<void>;
  /** Lo que se muestra sin notificaciones (un `EmptyState`). */
  empty: ReactNode;
  /** "compact": filas sin tarjeta y textos recortados, para la ventana de la campana. */
  variant?: "cards" | "compact";
  /** Nombre accesible de la lista. */
  label?: string;
  /** Al abrir una (ej: cerrar la ventana de la campana antes de ir a lo que avisa). */
  onOpen?: () => void;
};

const itemClass = {
  cards: (unread: boolean) =>
    `flex w-full items-center gap-3 rounded-2xl border p-4 text-left transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0 active:scale-[0.99] active:shadow-none motion-reduce:transform-none ${
      unread ? "border-primary/30 bg-primary/8" : "border-border bg-surface"
    }`,
  compact: (unread: boolean) =>
    `flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left transition hover:bg-surface active:scale-[0.99] motion-reduce:transform-none ${
      unread ? "bg-primary/8" : ""
    }`,
};

/**
 * Notificaciones de la campana, de la más nueva a la más antigua. Las no leídas se resaltan (fondo del color
 * principal y título en negrita) y las leídas se atenúan. Tocar una la marca como leída y lleva a lo que avisa;
 * es un formulario, así funciona también sin JavaScript.
 */
export function NotificationList({
  items,
  openAction,
  empty,
  variant = "cards",
  label = "Notificaciones",
  onOpen,
}: Props) {
  if (items.length === 0) return empty;
  const compact = variant === "compact";
  return (
    <ul aria-label={label} className={compact ? "space-y-1" : "space-y-3"}>
      {items.map((item) => (
        <li key={item.id} data-unread={item.unread || undefined}>
          <form action={openAction} onSubmit={onOpen}>
            <input type="hidden" name="id" value={item.id} />
            <button type="submit" className={itemClass[variant](item.unread)}>
              <span className="min-w-0 flex-1 space-y-1">
                <span className="flex items-start justify-between gap-3">
                  <span
                    className={`flex min-w-0 items-start gap-2 ${compact ? "text-sm" : ""} ${item.unread ? "font-bold" : "font-medium text-muted"}`}
                  >
                    {item.unread && (
                      <span
                        aria-hidden
                        className={`${compact ? "mt-1.5" : "mt-2"} h-2 w-2 shrink-0 rounded-full bg-primary forced-colors:bg-[CanvasText]`}
                      />
                    )}
                    <span className={compact ? "line-clamp-2" : ""}>
                      {item.unread && <span className="sr-only">{`No leída: ${item.title}`}</span>}
                      <span aria-hidden={item.unread || undefined}>{item.title}</span>
                    </span>
                  </span>
                  <time dateTime={item.dateTime} className="shrink-0 text-xs text-muted">
                    {item.dateLabel}
                  </time>
                </span>
                {item.body && (
                  <span
                    className={`block ${compact ? "line-clamp-2 text-xs" : "text-sm"} ${compact && item.unread ? "pl-4" : ""} ${item.unread ? "" : "text-muted"}`}
                  >
                    {item.body}
                  </span>
                )}
              </span>
              {item.href && <ChevronRightIcon className={`${compact ? "h-4 w-4" : "h-5 w-5"} shrink-0 text-muted`} />}
            </button>
          </form>
        </li>
      ))}
    </ul>
  );
}
