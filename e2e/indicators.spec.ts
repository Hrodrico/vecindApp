import { expect, test } from "@playwright/test";
import { actAs } from "./session";
import { config, demo } from "./site";

/** Móvil y escritorio comparten el almacenamiento, pero los indicadores solo se leen: basta una vivienda. */
const unit = demo.units[0];

test.describe("indicadores", () => {
  test.skip(!config.modules.indicators, "El condominio no tiene indicadores.");

  test("la administración ve todas las áreas, los gráficos como tabla y descarga el CSV", async ({ page }) => {
    await actAs(page, { role: "admin" });
    await page.goto("/indicadores");
    await expect(page.getByRole("heading", { level: 1, name: config.labels.indicators })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Estacionamientos de visitas" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Uso de la app y comunidad" })).toBeVisible();

    const chart = page.getByRole("figure", { name: "Reservas por mes" });
    await chart.getByText("Ver como tabla").click();
    await expect(chart.getByRole("row")).toHaveCount(13);
    await expect(page.getByRole("heading", { level: 3, name: "Viviendas que más reservan" })).toBeVisible();

    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Descargar CSV" }).click();
    expect((await download).suggestedFilename()).toMatch(/^indicadores-\d{4}-\d{2}\.csv$/);
  });

  test("la vecina ve solo estacionamientos y solicitudes, sin el detalle por vivienda", async ({ page }) => {
    await actAs(page, { role: "resident", unitId: unit.id });
    await page.goto("/indicadores");
    const sections = page.getByRole("heading", { level: 2 });
    await expect(sections.first()).toBeVisible();
    const names = await sections.allTextContents();
    expect(names.filter((name) => !name.startsWith("Lo que cambió"))).toEqual([
      ...(config.modules.parking ? ["Estacionamientos de visitas"] : []),
      ...(config.modules.maintenance ? ["Solicitudes de mantención"] : []),
    ]);
    await expect(page.getByRole("link", { name: "Descargar CSV" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Resumen para la asamblea" })).toHaveCount(0);
  });

  test("el comité abre el resumen para la asamblea, sin el detalle por vivienda", async ({ page }) => {
    await actAs(page, { role: "committee", unitId: unit.id });
    await page.goto("/indicadores");
    await page.getByRole("link", { name: "Resumen para la asamblea" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Resumen para la asamblea" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Imprimir o guardar como PDF" })).toBeVisible();
    await expect(page.getByText("Viviendas que más reservan")).toHaveCount(0);
  });

  test("la conserjería no los ve", async ({ page }) => {
    await actAs(page, { role: "concierge" });
    await page.goto("/indicadores");
    await expect(page.getByRole("heading", { level: 1, name: config.labels.indicators })).toHaveCount(0);
    await expect(page.getByRole("link", { name: config.labels.indicators })).toHaveCount(0);
  });
});
