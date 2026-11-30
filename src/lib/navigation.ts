import type { ModuleKey, SiteConfig } from "@/types/site";

/** Ícono de cada destino; el componente de navegación lo traduce a un SVG. */
export type NavIcon = "home" | "parking" | "community" | "settings";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
};

/** URL pública de cada módulo (en español, la ve el vecino). */
export const moduleHrefs: Record<ModuleKey, string> = {
  parking: "/estacionamientos",
  community: "/comunidad",
};

const moduleIcons: Record<ModuleKey, NavIcon> = {
  parking: "parking",
  community: "community",
};

// * Orden de las pestañas: lo de uso diario primero.
const moduleOrder: ModuleKey[] = ["parking", "community"];

export const ADMIN_HREF = "/administracion";

/**
 * Destinos de la navegación principal: el inicio, los módulos indicados en `modules` y, para
 * quien puede administrar, la administración.
 */
export function buildNavigation(
  config: Pick<SiteConfig, "modules" | "labels">,
  options: { admin?: boolean } = {},
): NavItem[] {
  const items: NavItem[] = [{ href: "/", label: "Inicio", icon: "home" }];
  for (const key of moduleOrder) {
    if (config.modules[key]) items.push({ href: moduleHrefs[key], label: config.labels[key], icon: moduleIcons[key] });
  }
  if (options.admin) items.push({ href: ADMIN_HREF, label: "Administración", icon: "settings" });
  return items;
}

/** Un destino está activo en su ruta y sus subrutas; el inicio, solo en "/". */
export function isActiveHref(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
