import { expect, test } from "@playwright/test";
import { actAs } from "./session";

test("solo el super administrador ve el espacio usado en la nube", async ({ page }) => {
  await actAs(page, { role: "superadmin" });
  await page.goto("/administracion");
  await expect(page.getByRole("heading", { name: "Almacenamiento", exact: true })).toBeVisible();
  await expect(page.getByRole("meter", { name: "Base de datos" })).toBeVisible();
  await expect(page.getByRole("meter", { name: "Fotos" })).toBeVisible();

  await actAs(page, { role: "admin" });
  await page.goto("/administracion");
  await expect(page.getByRole("heading", { name: "Módulos" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Almacenamiento", exact: true })).toHaveCount(0);
});
