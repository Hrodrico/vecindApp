import { expect, type Page } from "@playwright/test";
import { activeSite } from "../src/sites";

// El servidor de pruebas hereda SITE_ID, así que este es el mismo condominio que se sirve.
export const { config, demo } = activeSite;

/**
 * En celular abre "Más" en la barra inferior, si existe (las secciones que no caben). Reintenta el toque
 * por si llega antes de que la página responda (aún sin hidratar). En computador no hace nada.
 */
export async function openNavigation(page: Page) {
  const more = page.getByRole("button", { name: "Más", exact: true }).filter({ visible: true });
  if (!(await more.count())) return;
  await expect(async () => {
    if ((await more.getAttribute("aria-expanded")) !== "true") await more.click();
    await expect(more).toHaveAttribute("aria-expanded", "true", { timeout: 1000 });
  }).toPass();
}

/** Va a una sección desde la navegación principal (en celular, si no está en la barra, desde "Más"). */
export async function goToSection(page: Page, label: string) {
  const link = page
    .getByRole("navigation", { name: "Principal" })
    .getByRole("link", { name: label })
    .filter({ visible: true });
  if (!(await link.count())) await openNavigation(page);
  await link.click();
}

/**
 * Abre en Administración el desplegable con las secciones de un módulo (parte cerrado). Reintenta por si
 * el toque llega antes de que la página responda.
 */
export async function openSections(page: Page, moduleLabel: string) {
  const details = page.locator(`details:has(> summary[aria-label^="Secciones de ${moduleLabel} ("])`);
  if ((await details.getAttribute("open")) !== null) return;
  await details.locator("summary").click();
  await expect(details).toHaveAttribute("open", "");
}

/**
 * Notificación de la app (ej: "Patente BBCC-12 agregada"): los éxitos salen en la región
 * "Notificaciones" (Sonner, ver `ui/Toaster`). Coincide con parte del texto. Las notificaciones van sin
 * punto final (`toastText`): se le quita también al texto buscado, así el test usa el mensaje de la acción.
 */
export function notification(page: Page, text: string | RegExp) {
  const wanted = typeof text === "string" ? text.trim().replace(/(?<!\.)\.$/, "") : text;
  return page.getByRole("region", { name: /^Notificaciones/ }).getByText(wanted);
}
