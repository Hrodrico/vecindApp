import { expect, type Locator, type Page } from "@playwright/test";
import { actAs } from "./session";
import { config } from "./site";

/**
 * Enciende el conserje de turno y, si está contratada, la huella de cada conserje (como administración). Con la huella
 * encendida, quien entra con su PIN y aún no la registra pasa por la pantalla que se la ofrece.
 * ! Solo se encienden (nunca se apagan en los tests): apagarlos rompería a los demás proyectos, que corren en paralelo.
 */
export async function turnOnConciergeShift(page: Page): Promise<void> {
  await actAs(page, { role: "admin" });
  await page.goto("/administracion");
  const shift = page.getByRole("switch", { name: "Conserje de turno" });
  if ((await shift.getAttribute("aria-checked")) === "false") await shift.click();
  await expect(shift).toHaveAttribute("aria-checked", "true");
  if (!config.features.conciergeFingerprint) return;
  await page.getByLabel(/^Secciones de Conserje de turno/).click();
  const fingerprint = page.getByRole("switch", { name: "Identificarse con huella" });
  if ((await fingerprint.getAttribute("aria-checked")) === "false") await fingerprint.click();
  await expect(fingerprint).toHaveAttribute("aria-checked", "true");
}

/** El aviso de privacidad que cada conserje lee en su primer turno, antes de todo lo demás. */
export async function readConciergeNotice(page: Page, name: string): Promise<void> {
  await expect(page).toHaveURL(/\/ingresar\/privacidad$/);
  await expect(page.getByText(`${name}, lee esto antes de seguir.`)).toBeVisible();
  await page.getByRole("checkbox", { name: /Declaro haber leído/ }).check();
  await page.getByRole("button", { name: "Entendido" }).click();
  await expect(page).not.toHaveURL(/\/ingresar/);
}

/** Con la huella encendida, después del PIN se ofrece registrarla: "Ahora no" sigue al inicio. */
export async function skipFingerprintOffer(page: Page): Promise<void> {
  if (!config.features.conciergeFingerprint) return;
  await expect(page.getByRole("heading", { level: 1, name: "Registra tu huella" })).toBeVisible();
  await page.getByRole("link", { name: "Ahora no" }).click();
  await expect(page).not.toHaveURL(/\/turno/);
}

/**
 * El registro de un reemplazo en `/turno`: con conserjes en la lista se abre con "No estoy en la lista"; sin ninguno
 * (la base recién creada) ya está a la vista.
 */
export async function openReplacementForm(page: Page): Promise<Locator> {
  const open = page.getByRole("button", { name: "No estoy en la lista" });
  const form = page.getByRole("region", { name: "Regístrate como reemplazo" });
  await expect(open.or(form)).toBeVisible();
  if (await open.isVisible()) await open.click();
  return form;
}
