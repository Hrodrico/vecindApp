import { expect, test } from "@playwright/test";
import { actAs } from "./session";

/**
 * * Guía de uso (/ayuda): cada perfil llega desde el menú de la cuenta y ve su guía; la gestión elige entre ambas.
 * * Sin textos del condominio: solo los de la guía, que son iguales en toda comunidad.
 */
test.describe("Ayuda", () => {
  test("el vecino llega desde el menú, busca en las preguntas y abre la guía completa", async ({ page }) => {
    await actAs(page);
    await page.goto("/");
    await page.locator('header summary[aria-label^="Modo demo"], header summary[aria-label^="Cuenta de"]').click();
    await page.getByRole("link", { name: "Ayuda" }).click();
    await expect(page).toHaveURL(/\/ayuda$/);
    await expect(page.getByRole("heading", { name: "Ayuda", level: 1 })).toBeVisible();
    // * Sin pestañas: el vecino ve solo su guía.
    await expect(page.getByRole("navigation", { name: "Guía" })).toHaveCount(0);

    // * De entrada, 5 preguntas; el buscador busca en todas y abre las que coinciden.
    const faqs = page.getByRole("region", { name: "Preguntas frecuentes" });
    await expect(faqs.locator("details")).toHaveCount(5);
    await faqs.getByLabel("Buscar en las preguntas frecuentes").fill("contrasena");
    const found = faqs.locator("details");
    await expect(found).toHaveCount(1);
    await expect(found).toHaveAttribute("open", "");

    await expect(page.getByRole("heading", { name: "Lo básico" })).toBeVisible();
    await page.getByRole("link", { name: "Ver la guía completa" }).click();
    await expect(page.getByRole("heading", { name: "Guía completa", level: 1 })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Contenido de la guía" })).toBeVisible();
  });

  test("la caseta ve su guía y la imprime", async ({ page }) => {
    await actAs(page, { role: "concierge" });
    await page.goto("/ayuda");
    await expect(page.getByRole("heading", { name: "Lo básico" })).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Guía" })).toHaveCount(0);
    await page.getByRole("link", { name: "Imprimir para la caseta" }).click();
    await expect(page).toHaveURL(/\/ayuda\/imprimir\?guia=conserjeria$/);
    await expect(page.getByRole("heading", { name: "Preguntas frecuentes" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Imprimir o guardar como PDF" })).toBeVisible();
  });

  test("la administración parte en la guía de la caseta y cambia a la de los vecinos", async ({ page }) => {
    await actAs(page, { role: "admin" });
    await page.goto("/ayuda");
    const tabs = page.getByRole("navigation", { name: "Guía" });
    const current = tabs.locator('[aria-current="page"]');
    await expect(current).not.toHaveText("Vecinos");
    await tabs.getByRole("link", { name: "Vecinos" }).click();
    await expect(page).toHaveURL(/guia=vecinos/);
    await expect(current).toHaveText("Vecinos");
    await expect(page.getByRole("heading", { name: "Lo básico" })).toBeVisible();
  });
});
