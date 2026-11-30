import type { ReactNode } from "react";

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
};

/** Avisos que el vecino debe leer antes de actuar (ej: normas del estacionamiento). */
export function NoticeList({ title, items }: Props) {
  if (items.length === 0) return null;

  return (
    <aside aria-label={title} className="rounded-2xl border border-accent bg-accent/15 p-4">
      <p className="text-sm font-semibold text-accent-text">{title}</p>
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
              <p className="text-foreground/85">{item.message}</p>
            </div>
          </li>
        ))}
      </ul>
    </aside>
  );
}
