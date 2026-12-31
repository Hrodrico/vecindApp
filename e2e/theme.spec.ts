import { expect, test } from "@playwright/test";
import { config } from "./site";

test.describe("modo oscuro", () => {
  test.skip(!config.themeDark, "El negocio no define paleta oscura");

  test("sigue la preferencia del sistema al entrar", async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: "dark" });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await context.close();
  });

  test("el botón cambia el tema y la elección se mantiene al recargar", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    const html = page.locator("html");
    await expect(html).not.toHaveClass(/\bdark\b/);

    // * El interruptor vive en el menú de la cuenta (en el modo demo, en el panel "Demo").
    await page.locator('header summary[aria-label^="Modo demo"], header summary[aria-label^="Cuenta de"]').click();
    const toggle = page.getByRole("switch", { name: "Modo oscuro" });
    await toggle.click();
    await expect(html).toHaveClass(/\bdark\b/);
    await expect(toggle).toHaveAttribute("aria-checked", "true");

    // El script inicial aplica la elección guardada antes de pintar, aunque el sistema esté en claro.
    await page.reload();
    await expect(html).toHaveClass(/\bdark\b/);
    const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(background).not.toBe("rgb(255, 255, 255)");
  });
});

test.describe("alto contraste", () => {
  // * El sistema iguala los fondos: lo relleno y lo elegido se distinguen por su borde (reglas de globals.css).
  test("los botones principales y la sección actual del menú se distinguen por su borde", async ({ browser }) => {
    const context = await browser.newContext({ forcedColors: "active" });
    const page = await context.newPage();
    await page.goto("/estacionamientos");
    await expect(page.getByRole("button", { name: "Reservar", exact: true })).toHaveCSS("border-top-width", "2px");
    const menu = page.getByRole("navigation", { name: "Principal" }).filter({ visible: true });
    await expect(menu.locator('[aria-current="page"]').first()).toHaveCSS("border-top-width", "3px");
    await context.close();
  });
});
