import { expect, type Locator, type Page } from "@playwright/test";
import { activeSite } from "../src/sites";

// El servidor de pruebas hereda SITE_ID, así que este es el mismo condominio que se sirve.
export const { config, demo } = activeSite;

/** La navegación principal que se ve: la barra inferior en celular o la lateral en computador. */
const mainNavigation = (page: Page) =>
  page.getByRole("navigation", { name: "Principal" }).filter({ visible: true }).first();

/**
 * En celular abre "Más" en la barra inferior, si existe (las secciones que no caben). Reintenta el toque
 * por si llega antes de que la página responda (aún sin hidratar). En computador no hace nada.
 */
export async function openNavigation(page: Page) {
  // ! La barra llega por streaming: sin esperarla parecería que no hay "Más".
  await expect(mainNavigation(page)).toBeVisible();
  const more = page.getByRole("button", { name: "Más", exact: true }).filter({ visible: true });
  if (!(await more.count())) return;
  await expect(async () => {
    if ((await more.getAttribute("aria-expanded", { timeout: 1000 })) !== "true") await more.click({ timeout: 1000 });
    await expect(more).toHaveAttribute("aria-expanded", "true", { timeout: 1000 });
  }).toPass();
}

/**
 * Va a una sección desde la navegación principal (en celular, si no está en la barra, desde "Más").
 * ! Reintenta completo: la barra provisoria se reemplaza por la de la sesión, que aparece con "Más" cerrado.
 */
export async function goToSection(page: Page, label: string) {
  const link = mainNavigation(page).getByRole("link", { name: label }).filter({ visible: true });
  await expect(async () => {
    if (!(await link.count())) await openNavigation(page);
    await link.click({ timeout: 2000 });
  }).toPass();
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

const dayName = new Intl.DateTimeFormat("es", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const monthName = new Intl.DateTimeFormat("es", { timeZone: "UTC", month: "long", year: "numeric" });

/**
 * Elige un día ("AAAA-MM-DD") en el calendario de la app (`DateField`, o el título del libro): lo abre tocando
 * `trigger`, avanza o retrocede los meses hasta el del día y lo toca por su nombre ("martes, 15 de diciembre de 2026").
 */
export async function pickDate(page: Page, trigger: Locator, value: string) {
  await trigger.click();
  const target = new Date(`${value}T12:00:00Z`);
  const dialog = page.getByRole("dialog");
  const wanted = monthName.format(target).replace(" de ", " ");
  for (let step = 0; step < 36; step++) {
    const shown = (await dialog.getByRole("grid").getAttribute("aria-label")) ?? "";
    if (shown === wanted) break;
    const [month, year] = shown.split(" ");
    const months = [...Array(12)].map((_, i) => monthName.format(new Date(Date.UTC(2026, i, 1))).split(" ")[0]);
    const shownIndex = Number(year) * 12 + months.indexOf(month);
    const targetIndex = target.getUTCFullYear() * 12 + target.getUTCMonth();
    await dialog
      .getByRole("button", { name: shownIndex < targetIndex ? "Ir al mes siguiente" : "Ir al mes anterior" })
      .click();
  }
  await dialog.getByRole("button", { name: new RegExp(dayName.format(target)) }).click();
}

/**
 * * El campo para agregar una patente, que va plegado en "+ Patente nueva" (abierto si la vivienda aún no tiene). Lo
 * * abre solo si está cerrado: tocarlo abierto lo cerraría.
 */
export async function newPlateField(scope: Page | Locator) {
  const field = scope.getByLabel("Patente", { exact: true });
  const toggle = scope.getByText("Patente nueva", { exact: true });
  // * Se espera a que la página cargue: antes, el formulario parecería cerrado aunque venga abierto.
  await expect(toggle).toBeVisible();
  const open = await toggle.evaluate((summary) => (summary.parentElement as HTMLDetailsElement).open);
  if (!open) await toggle.click();
  await expect(field).toBeVisible();
  return field;
}
