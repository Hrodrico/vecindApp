"use client";

import type { ComponentType, SVGProps } from "react";
import { NAV_SIDE_STORAGE_KEY, type NavSide } from "@/lib/navigation";
import { SidebarLeftIcon, SidebarRightIcon } from "@/components/ui/icons";
import { setRootPreference, useRootAttribute } from "./root-preference";

const options: { value: NavSide; label: string; Icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { value: "left", label: "Izquierda", Icon: SidebarLeftIcon },
  { value: "right", label: "Derecha", Icon: SidebarRightIcon },
];

/** Elige a qué lado va la barra de navegación en computador; se recuerda en este navegador. */
export function NavSideToggle() {
  const side: NavSide = useRootAttribute("data-nav-side") === "right" ? "right" : "left";

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Menú en computador</legend>
      <div className="flex max-w-sm gap-2">
        {options.map(({ value, label, Icon }) => (
          <label
            key={value}
            className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border border-control px-4 text-sm font-semibold transition hover:border-primary has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-2 has-focus-visible:outline-primary"
          >
            <input
              type="radio"
              name="nav-side"
              value={value}
              checked={side === value}
              onChange={() =>
                setRootPreference("data-nav-side", NAV_SIDE_STORAGE_KEY, value === "right" ? "right" : null)
              }
              className="sr-only"
            />
            {/* * El ícono va del lado que nombra: a la izquierda en "Izquierda", a la derecha en "Derecha". */}
            {value === "left" && <Icon className="h-5 w-5 shrink-0" />}
            {label}
            {value === "right" && <Icon className="h-5 w-5 shrink-0" />}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
