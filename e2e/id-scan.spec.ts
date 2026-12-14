import { expect, test } from "@playwright/test";
import { actAs } from "./session";
import { config } from "./site";

/**
 * * Corre solo en el proyecto "camera" (playwright.config.ts): Chromium con una cámara falsa que muestra
 * * una cédula ficticia. Prueba el recorrido real en el navegador: el OCR cargado desde /ocr con la
 * * política de seguridad de la app, la lectura de la MRZ y el formulario completo.
 */
test("conserjería escanea la cédula y se completan el RUT y el nombre", async ({ page }) => {
  test.skip(!config.modules.visitors || !config.features.visitorsIdScan, "El condominio no escanea cédulas.");
  await actAs(page, { role: "concierge" });
  await page.goto("/visitas");
  await page.getByRole("button", { name: /^Escanear (QR o )?documento$/ }).click();
  await expect(page.getByRole("dialog", { name: /^Escanear (QR, )?cédula o licencia$/ })).toBeVisible();
  /**
   * * La primera vez descarga el modelo (~10 MB, desde la propia app). "Cédula leída" dura menos de un
   * * segundo (DONE_MS), menos que el intervalo con que Playwright revisa: se espera el resultado, no el aviso.
   */
  await expect(page.getByLabel("RUT", { exact: true })).toHaveValue("12.345.678-5", { timeout: 45_000 });
  await expect(page.getByRole("dialog", { name: /^Escanear (QR, )?cédula o licencia$/ })).toBeHidden();

  await expect(page.getByLabel("RUT", { exact: true })).toHaveValue("12.345.678-5");
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("Ana Maria");
  await expect(page.getByLabel("Apellido", { exact: true })).toHaveValue("Perez Soto");
  // * Se pide revisar el nombre (la MRZ no lleva tildes ni ñ); si ese RUT ya vino, el aviso es el de visita conocida.
  await expect(page.getByText(/Leímos el RUT y el nombre de la cédula|Visita conocida/)).toBeVisible();
});
