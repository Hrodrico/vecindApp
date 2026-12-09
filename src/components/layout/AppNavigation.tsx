"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavItem } from "@/lib/navigation";
import { isActiveHref } from "@/lib/navigation";
import { Tooltip } from "@/components/ui/Tooltip";
import { BottomNavigation } from "./BottomNavigation";
import { navIcons } from "./navIcons";
import { useRootAttribute } from "./root-preference";

type Props = {
  items: NavItem[];
  /** "side": barra lateral en computador. "bottom": barra inferior en celular. */
  variant: "side" | "bottom";
};

/**
 * Navegación principal: barra lateral en computador (a la izquierda o a la derecha, según Mi Perfil) y
 * barra inferior en celular, donde lo que no cabe va en "Más". Así caben los módulos que vienen.
 */
export function AppNavigation({ items, variant }: Props) {
  const pathname = usePathname();
  // * Comprimida (botón ☰ del header) solo se ven los íconos: el nombre sale al pasar el mouse.
  const collapsed = useRootAttribute("data-nav-collapsed") === "true";

  if (variant === "bottom") return <BottomNavigation items={items} />;

  return (
    <nav aria-label="Principal">
      <ul className="space-y-1 text-sm font-medium">
        {items.map((item) => {
          const active = isActiveHref(item.href, pathname);
          const Icon = navIcons[item.icon];
          return (
            <li key={item.href}>
              <Tooltip label={item.label} side="right" disabled={!collapsed}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  // * La actual, con un tono claro del color principal: el relleno sólido se confundía con un botón.
                  className={`flex min-h-11 items-center gap-3 rounded-xl px-3 whitespace-nowrap transition in-data-[nav-collapsed=true]:justify-center in-data-[nav-collapsed=true]:px-0 ${
                    active ? "bg-primary/12 font-semibold text-primary" : "text-foreground/80 hover:bg-accent/25"
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <span className="in-data-[nav-collapsed=true]:sr-only">{item.label}</span>
                </Link>
              </Tooltip>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
