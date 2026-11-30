import type { SiteConfig } from "@/types/site";

/** Ícono de cada destino; el componente de navegación lo traduce a un SVG. */
export type NavIcon = "home" | "parking" | "settings";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
};

/** URL pública de cada módulo (en español, la ve el vecino). */
export const moduleHrefs = {
  parking: "/estacionamientos",
} as const;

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
  if (config.modules.parking) {
    items.push({ href: moduleHrefs.parking, label: config.labels.parking, icon: "parking" });
  }
  if (options.admin) items.push({ href: ADMIN_HREF, label: "Administración", icon: "settings" });
  return items;
}

/** Un destino está activo en su ruta y sus subrutas; el inicio, solo en "/". */
export function isActiveHref(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
