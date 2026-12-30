"use client";

import { PendingLink, usePendingTarget } from "@/components/ui/PendingNavigation";

type Props = {
  items: { href: string; label: string; current: boolean }[];
};

/**
 * Filtro del muro por etiqueta: "Todo", "Navidad", "Avisos"… (cada uno muestra todos los años).
 * * La etiqueta tocada se marca de inmediato, mientras la grilla muestra su esqueleto (PendingNavigation).
 */
export function TagFilter({ items }: Props) {
  const target = usePendingTarget();

  return (
    <nav aria-label="Filtrar por etiqueta">
      <ul className="flex gap-2 overflow-x-auto pb-1">
        {items.map((item) => {
          const current = target ? item.href === target : item.current;
          return (
            <li key={item.href} className="shrink-0">
              <PendingLink
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold transition ${
                  current
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-control bg-background hover:bg-surface"
                }`}
              >
                {item.label}
              </PendingLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
