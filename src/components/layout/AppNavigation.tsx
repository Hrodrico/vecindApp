"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavIcon, NavItem } from "@/lib/navigation";
import { isActiveHref } from "@/lib/navigation";
import { BadgeIcon, HomeIcon, ParkingIcon, SettingsIcon, UsersIcon } from "@/components/ui/icons";

const icons: Record<NavIcon, typeof HomeIcon> = {
  home: HomeIcon,
  parking: ParkingIcon,
  visitors: BadgeIcon,
  community: UsersIcon,
  settings: SettingsIcon,
};

type Props = {
  items: NavItem[];
  /** "tabs": barra inferior fija en móvil. "bar": enlaces en el header en escritorio. */
  variant: "tabs" | "bar";
};

/** Navegación principal: pestañas abajo en móvil (al alcance del pulgar) y enlaces arriba en escritorio. */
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

  return (
    // * pb con safe-area: en iPhone la barra no queda bajo el indicador de inicio.
    <nav
      aria-label="Principal"
      className="material-bar fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="mx-auto flex max-w-md">
        {items.map((item) => {
          const active = isActiveHref(item.href, pathname);
          const Icon = icons[item.icon];
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition active:scale-95 motion-reduce:active:scale-100 ${
                  active ? "text-primary" : "text-muted"
                }`}
              >
                <span
                  className={`flex h-8 w-14 items-center justify-center rounded-full transition ${active ? "bg-primary/15" : ""}`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
