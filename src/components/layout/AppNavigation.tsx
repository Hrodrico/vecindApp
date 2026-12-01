"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavItem } from "@/lib/navigation";
import { isActiveHref } from "@/lib/navigation";
import { MobileMenu } from "./MobileMenu";

type Props = {
  items: NavItem[];
  /** "bar": enlaces en el header en escritorio. "menu": menú desplegable en celular. */
  variant: "bar" | "menu";
};

/**
 * Navegación principal: enlaces en el header en escritorio y menú desplegable en celular (con muchas
 * secciones, las pestañas inferiores no cabían).
 */
export function AppNavigation({ items, variant }: Props) {
  const pathname = usePathname();

  if (variant === "bar") {
    return (
      <nav aria-label="Principal" className="hidden lg:block">
        <ul className="flex items-center gap-1 text-sm font-medium">
          {items.map((item) => {
            const active = isActiveHref(item.href, pathname);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-full px-4 py-2 transition hover:bg-accent/25 active:bg-accent/25 ${
                    active ? "bg-primary text-primary-foreground hover:bg-primary" : "text-foreground/80"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  return <MobileMenu items={items} />;
}
