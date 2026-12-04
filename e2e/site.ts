import { expect, type Page } from "@playwright/test";
import { activeSite } from "../src/sites";

// El servidor de pruebas hereda SITE_ID, así que este es el mismo condominio que se sirve.
export const { config, demo } = activeSite;

/**
 * Abre la navegación principal si hace falta: en celular es un menú desplegable. Reintenta el toque
 * por si llega antes de que la página responda (aún sin hidratar).
 */
export async function openNavigation(page: Page) {
  const menuButton = page.getByRole("button", { name: "Abrir menú" });
  if (!(await menuButton.isVisible())) return;
  await expect(async () => {
    if (await menuButton.isVisible()) await menuButton.click();
    await expect(page.getByRole("button", { name: "Cerrar menú" })).toBeVisible({ timeout: 1000 });
  }).toPass();
}

/** Va a una sección desde la navegación principal (en celular, abriendo antes el menú). */
export async function goToSection(page: Page, label: string) {
  await openNavigation(page);
  await page
    .getByRole("navigation", { name: "Principal" })
    .getByRole("link", { name: label })
    .filter({ visible: true })
    .click();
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
