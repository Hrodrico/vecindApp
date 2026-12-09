import { expect, test } from "@playwright/test";
import { actAs } from "./session";
import { notification } from "./site";

/**
 * * Plazos de conservación. Se guardan todos juntos: solo el proyecto de celular los cambia, para que el de
 * * escritorio (en paralelo, contra el mismo almacenamiento) no pise el cambio.
 */
test("la administración cambia un plazo de conservación", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Un solo proyecto cambia los plazos.");
  await actAs(page, { role: "admin" });
  await page.goto("/administracion");
  await page.getByRole("link", { name: /Plazos de conservación/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Plazos de conservación" })).toBeVisible();

  const visitors = page.getByLabel("Registro de visitas");
  await expect(visitors).toHaveValue("18");
  await expect(page.getByLabel("Personas dadas de baja")).toHaveValue("48");
  await visitors.selectOption("24");
  await page.getByRole("button", { name: "Guardar plazos" }).click();
  await expect(notification(page, "Registro de visitas: 24 meses")).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Registro de visitas")).toHaveValue("24");
});

test("el comité no ve los plazos de conservación", async ({ page }) => {
  await actAs(page, { role: "committee" });
  await page.goto("/administracion");
  await expect(page.getByRole("heading", { name: "Módulos" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Plazos de conservación/ })).toHaveCount(0);
  await page.goto("/administracion/plazos");
  await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
});
