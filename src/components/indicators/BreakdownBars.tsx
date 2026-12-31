import type { ReactNode } from "react";
export type BreakdownItem = { key: string; label: string; value: number; display: string };

type Props = {
  title: string;
  description?: string;
  items: BreakdownItem[];
  emptyText: string;
  /** Arriba a la derecha (ej: la estrella de favoritos). */
  action?: ReactNode;
};

/**
 * * Reparto en barras horizontales (por categoría, por tipo, por hora): cada barra mide respecto de la mayor y el
 * * número va escrito al lado, así se lee sin depender del color ni del largo.
 */
export function BreakdownBars({ title, description, items, emptyText, action }: Props) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-border bg-background p-4">
      <header className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">{title}</h3>
          {description && <p className="text-sm text-muted">{description}</p>}
        </div>
        {action}
      </header>
      {items.length === 0 ? (
        <p className="text-sm text-muted">{emptyText}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <li key={item.key} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm">
              <span className="truncate">{item.label}</span>
              <span aria-hidden className="h-2.5 rounded-full bg-primary/15">
                <span
                  className="block h-full rounded-full bg-primary forced-colors:bg-[CanvasText]"
                  style={{ width: `${Math.max(2, (item.value / max) * 100)}%` }}
                />
              </span>
              <span className="text-right tabular-nums">{item.display}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
