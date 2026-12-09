import { expect, test, type Page } from "@playwright/test";
import { actAs } from "./session";

/** Lo que este navegador recuerda como cerrado (`ADMIN_CLOSED_STORAGE_KEY`). */
function closedGroups(page: Page) {
  return page.evaluate(() => localStorage.getItem("admin-closed-groups"));
}

test("Administración recuerda en este navegador el grupo que se cerró", async ({ page }) => {
  await actAs(page, { role: "admin" });
  await page.goto("/administracion");
  const daily = page.getByRole("region", { name: "Día a día" });
  const neighbors = daily.getByRole("link", { name: /Personas, viviendas y patentes/ });
  await expect(neighbors).toBeVisible();

  await daily.getByRole("heading", { name: "Día a día" }).click();
  await expect(neighbors).toBeHidden();
  // * Cerrado, el resumen sigue diciendo qué tiene.
  await expect(daily.getByText(/· Vecinos ·/)).toBeVisible();
  // * Si se tocó antes de que cargara React, se guarda al cargar: se espera antes de recargar.
  await expect.poll(() => closedGroups(page)).toBe("dia-a-dia");

  await page.reload();
  await expect(page.getByRole("heading", { name: "Módulos" })).toBeVisible();
  await expect(neighbors).toBeHidden();

  await daily.getByRole("heading", { name: "Día a día" }).click();
  await expect(neighbors).toBeVisible();
  await expect.poll(() => closedGroups(page)).toBeNull();
  await page.reload();
  await expect(neighbors).toBeVisible();
});
