import { expect, test } from "@playwright/test";
import { actAs } from "./session";
import { config, demo, notification } from "./site";

/**
 * * El comité edita patentes si la administración lo habilita. Cada proyecto usa su propia vivienda y
 * * patente (corren en paralelo contra el mismo almacenamiento).
 * ! El interruptor solo se enciende (nunca se apaga aquí): apagarlo rompería al otro proyecto.
 */
const SWITCH = "El comité edita patentes";

test("el comité agrega y quita patentes cuando la administración lo habilita", async ({ page }, testInfo) => {
  test.skip(!config.features.committeeVehicles, "El condominio no tiene esta sección contratada.");
  const index = testInfo.project.name === "mobile" ? 0 : 1;
  const unit = demo.units[47 + index];
  const plate = index === 0 ? "PTMV10" : "PTES10";
  const dashed = `${plate.slice(0, 4)}-${plate.slice(4)}`;

  // * El comité no ve el interruptor: se lo da la administración, junto a Vecinos.
  await actAs(page, { role: "committee" });
  await page.goto("/administracion");
  await expect(page.getByRole("heading", { name: "Módulos" })).toBeVisible();
  await expect(page.getByRole("switch", { name: SWITCH })).toHaveCount(0);

  await actAs(page, { role: "admin" });
  await page.goto("/administracion");
  const toggle = page.getByRole("switch", { name: SWITCH });
  if ((await toggle.getAttribute("aria-checked")) === "false") await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");

  await actAs(page, { role: "committee" });
  await page.goto("/administracion");
  await page.getByRole("link", { name: /Patentes de cada vivienda/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Patentes" })).toBeVisible();
  await page.getByRole("searchbox", { name: "Buscar por casa, nombre o patente" }).fill(unit.label);
  const card = page.getByRole("listitem", { name: unit.label, exact: true });
  await card.getByLabel("Agregar patente").fill(plate);
  await card.getByRole("button", { name: "Agregar patente" }).click();
  await expect(notification(page, `Patente ${dashed} agregada a ${unit.label}.`)).toBeVisible();

  await card.getByRole("button", { name: `Quitar la patente ${dashed}` }).click();
  await expect(notification(page, `Patente ${dashed} quitada de ${unit.label}.`)).toBeVisible();
  await expect(card.getByRole("button", { name: `Quitar la patente ${dashed}` })).toHaveCount(0);
});

test("un vecino no entra a las patentes", async ({ page }) => {
  await actAs(page, { role: "resident" });
  await page.goto("/administracion/patentes");
  await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
});
