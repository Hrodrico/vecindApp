import { expect, test } from "@playwright/test";
import { CRITICAL } from "./env";
import { actAs } from "./session";
import { config, demo, notification } from "./site";

/**
 * * Cada proyecto (móvil y escritorio) usa sus propias viviendas y títulos: corren en paralelo contra
 * * el mismo almacenamiento.
 */
function fixtureFor(projectName: string) {
  const index = projectName === "mobile" ? 0 : 1;
  const tag = projectName === "mobile" ? "Movil" : "Escritorio";
  return {
    unit: demo.units[26 + index],
    other: demo.units[33 + index],
    common: `Basurero roto ${tag}`,
    private: `Humedad en el muro ${tag}`,
  };
}

test.describe("mantención", () => {
  test.skip(!config.modules.maintenance, "El condominio no tiene mantención.");

  test(
    "un vecino reporta, la gestión resuelve y cada uno ve lo que le corresponde",
    { tag: CRITICAL },
    async ({ page }, testInfo) => {
      const { unit, other, common, private: privateTitle } = fixtureFor(testInfo.project.name);
      const category = config.maintenance.categories[0].label;

      // * El vecino reporta un problema común y uno de su vivienda.
      await actAs(page, { role: "resident", unitId: unit.id });
      await page.goto("/mantencion");
      await page.getByRole("link", { name: "Reportar un problema" }).click();
      await page.getByLabel("¿Qué pasa?").fill(common);
      await page.getByLabel("Categoría").selectOption({ label: category });
      // * Una foto real: el navegador la comprime y el servidor la guarda en el bucket de mantención.
      await page.getByLabel("Agregar fotos").setInputFiles("public/logos/santa-herminia-mark.png");
      await page.getByRole("button", { name: "Enviar" }).click();
      await expect(notification(page, `Solicitud enviada: ${common}.`)).toBeVisible();
      await expect(page.getByRole("heading", { level: 1, name: common })).toBeVisible();
      const photo = page.getByRole("img", { name: `Foto 1 de 1: ${common}` }).first();
      await expect(photo).toBeVisible();
      const response = await page.request.get((await photo.getAttribute("src")) ?? "");
      expect(response.headers()["content-type"]).toMatch(/^image\/(webp|jpeg)$/);
      const commonUrl = page.url();

      await page.goto("/mantencion/reportar");
      await page.getByLabel(/En una vivienda/).check();
      await page.getByLabel("¿Qué pasa?").fill(privateTitle);
      await page.getByLabel("Categoría").selectOption({ label: category });
      await page.getByRole("button", { name: "Enviar" }).click();
      await expect(page.getByRole("heading", { level: 1, name: privateTitle })).toBeVisible();

      // * Otro vecino ve la común, pero no la de esa vivienda.
      await actAs(page, { role: "resident", unitId: other.id });
      await page.goto("/mantencion");
      const list = page.getByRole("list", { name: "Solicitudes" });
      await expect(list.getByRole("link", { name: new RegExp(common) })).toBeVisible();
      await expect(list.getByRole("link", { name: new RegExp(privateTitle) })).toHaveCount(0);

      // * La administración la resuelve con proveedor y costo.
      await actAs(page, { role: "admin" });
      await page.goto(commonUrl);
      await page.getByRole("button", { name: `Gestionar "${common}"` }).click();
      await page.getByRole("button", { name: "Cambiar estado" }).click();
      const panel = page.getByRole("region", { name: "Cambiar estado" });
      await panel.getByLabel("Nuevo estado").selectOption({ label: "Resuelta" });
      await panel.getByLabel(/^Nota/).fill("Se cambió el basurero");
      await panel.getByLabel(/^Proveedor/).fill("Proveedor Demo");
      await panel.getByLabel(/^Costo en pesos/).fill("25.000");
      await panel.getByRole("button", { name: "Guardar" }).click();
      await expect(notification(page, "quedó resuelta")).toBeVisible();
      await expect(page.getByText(/Proveedor Demo · \$\s?25\.000/)).toBeVisible();

      // * Quien la reportó ve el avance con la nota, pero no el proveedor ni el costo.
      await actAs(page, { role: "resident", unitId: unit.id });
      await page.goto(commonUrl);
      await expect(page.getByRole("list", { name: "Historial" })).toContainText("Se cambió el basurero");
      await expect(page.getByText(/Proveedor Demo/)).toHaveCount(0);
    },
  );
});
