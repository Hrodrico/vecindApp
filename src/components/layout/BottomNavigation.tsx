"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import type { NavItem } from "@/lib/navigation";
import { bottomNavigation, isActiveHref } from "@/lib/navigation";
import { MoreHorizontalIcon } from "@/components/ui/icons";
import { useDismiss } from "@/components/ui/useDismiss";
import { bottomBarClass } from "./nav-styles";
import { navIcons } from "./navIcons";

type Props = {
  items: NavItem[];
};

const tabClass =
  "flex min-h-14 w-full flex-col items-center justify-center gap-0.5 px-1 text-[11px] leading-tight transition active:bg-accent/15";
const tabStateClass = (active: boolean) => (active ? "font-bold text-primary" : "font-medium text-foreground/70");

/** Ícono de una pestaña; en la actual, sobre una pastilla del mismo tono que la barra lateral: el color solo no se nota. */
function TabIcon({ icon: Icon, active }: { icon: typeof MoreHorizontalIcon; active: boolean }) {
  return (
    <span
      data-active={active}
      className={`flex h-7 w-14 max-w-full shrink-0 items-center justify-center rounded-full transition-colors motion-reduce:transition-none ${
        active ? "bg-primary/15" : ""
      }`}
    >
      <Icon className="h-6 w-6 shrink-0" />
    </span>
  );
}

/**
 * Barra inferior del celular, al alcance del pulgar: las secciones más usadas (sin el inicio, que es el
 * logo del header) y "Más" con el resto, en un panel que sube sobre la barra. Se cierra con Esc, al tocar fuera o al elegir.
 */
export function BottomNavigation({ items }: Props) {
  const pathname = usePathname();
  const { tabs, more } = bottomNavigation(items);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  useDismiss(open, rootRef, (byKey) => {
    setOpen(false);
    if (byKey) moreRef.current?.focus();
  });
  const moreActive = more.some((item) => isActiveHref(item.href, pathname));

  return (
    <nav ref={rootRef} aria-label="Principal" className={bottomBarClass}>
      {more.length > 0 && (
        <ul
          id="more-navigation"
          aria-label="Más secciones"
          inert={!open}
          data-open={open}
          // * Sube desde la barra y vuelve por el mismo camino.
          className={`absolute inset-x-0 bottom-full origin-bottom border-t border-border bg-background px-4 py-2 shadow-lg transition-[opacity,transform,visibility] duration-200 ease-out motion-reduce:transform-none motion-reduce:transition-[opacity,visibility] ${
            open ? "visible translate-y-0 opacity-100" : "invisible translate-y-2 opacity-0"
          }`}
        >
          {more.map((item) => {
            const active = isActiveHref(item.href, pathname);
            const Icon = navIcons[item.icon];
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`-mx-2 flex min-h-12 items-center gap-3 rounded-lg px-2 text-base transition active:bg-accent/15 ${
                    active ? "bg-primary/15 font-bold text-primary" : "font-medium"
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <ul className="flex">
        {tabs.map((item) => {
          const active = isActiveHref(item.href, pathname);
          return (
            <li key={item.href} className="@container min-w-0 flex-1">
              <Link
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                // * El nombre accesible es siempre el completo, aunque se vea el corto.
                aria-label={item.shortLabel ? item.label : undefined}
                className={`${tabClass} ${tabStateClass(active)}`}
              >
                <TabIcon icon={navIcons[item.icon]} active={active} />
                {item.shortLabel ? (
                  // * Según el ancho real de la pestaña: el completo si cabe en una línea (tablet), si no el corto.
                  <>
                    <span aria-hidden className="max-w-full truncate @[6.5rem]:hidden">
                      {item.shortLabel}
                    </span>
                    <span aria-hidden className="hidden max-w-full truncate @[6.5rem]:inline">
                      {item.label}
                    </span>
                  </>
                ) : (
                  <span className="line-clamp-2 max-w-full text-center break-words hyphens-auto">{item.label}</span>
                )}
              </Link>
            </li>
          );
        })}
        {more.length > 0 && (
          <li className="min-w-0 flex-1">
            <button
              ref={moreRef}
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-expanded={open}
              aria-controls="more-navigation"
              // * La sección actual está dentro: es donde está la persona, aunque la pestaña no lleve su nombre.
              aria-current={moreActive || undefined}
              className={`${tabClass} ${tabStateClass(moreActive || open)}`}
            >
              <TabIcon icon={MoreHorizontalIcon} active={moreActive || open} />
              <span>Más</span>
            </button>
          </li>
        )}
      </ul>
    </nav>
  );
}
