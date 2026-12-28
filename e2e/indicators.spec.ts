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
    // * "Tu vivienda" depende de lo que haya hecho esa casa este mes: otro test la prueba.
    expect(names.filter((name) => !name.startsWith("Lo que cambió") && name !== "Tu vivienda")).toEqual([
      ...(config.modules.parking ? ["Estacionamientos de visitas"] : []),
      ...(config.modules.maintenance ? ["Solicitudes de mantención"] : []),
    ]);
    await expect(page.getByRole("link", { name: "Descargar CSV" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Resumen para la asamblea" })).toHaveCount(0);
  });

  test("cada vecina ve en Tu vivienda lo suyo del mes, primero", async ({ page }, testInfo) => {
    test.skip(!config.modules.maintenance, "El condominio no tiene solicitudes.");
    const title = `Indicador propio ${testInfo.project.name}`;
    await actAs(page, { role: "resident", unitId: unit.id });
    await page.goto("/solicitudes/mantencion/reportar");
    await page.getByLabel("¿Qué pasa?").fill(title);
    await page.getByLabel("Categoría").selectOption({ label: config.maintenance.categories[0].label });
    await page.getByRole("button", { name: "Enviar reporte" }).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();

    await page.goto("/indicadores");
    await expect(page.getByRole("heading", { level: 2 }).filter({ hasNotText: "Lo que cambió" }).first()).toHaveText(
      "Tu vivienda",
    );
    await expect(page.locator('[data-section="tu-vivienda"]').getByText("Tus solicitudes")).toBeVisible();
  });

  test("marca un indicador con la estrella, lo ve en su inicio y lo quita", async ({ page }, testInfo) => {
    test.skip(!config.modules.parking, "El condominio no tiene estacionamientos.");
    // * Los favoritos son de cada persona: cada proyecto usa un perfil distinto para no pisarse.
    await actAs(page, testInfo.project.name === "desktop" ? { role: "admin" } : { role: "committee", unitId: unit.id });
    await page.goto("/indicadores");
    await page.getByRole("button", { name: "Agregar Reservas por mes a tu inicio" }).click();
    await expect(page.getByRole("button", { name: "Quitar Reservas por mes de tu inicio" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await page.goto("/");
    const favorites = page.getByRole("region", { name: "Tus indicadores" });
    await expect(favorites.getByText("Reservas por mes")).toBeVisible();
    await favorites.getByRole("link").filter({ hasText: "Reservas por mes" }).click();
    await expect(page).toHaveURL(/\/indicadores#/);

    await page.getByRole("button", { name: "Quitar Reservas por mes de tu inicio" }).click();
    await expect(page.getByRole("button", { name: "Agregar Reservas por mes a tu inicio" })).toBeVisible();
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Tus indicadores" })).toHaveCount(0);
  });

  test("el comité abre el resumen para la asamblea, sin el detalle por vivienda", async ({ page }) => {
    await actAs(page, { role: "committee", unitId: unit.id });
    await page.goto("/indicadores");
    await page.getByRole("link", { name: "Resumen para la asamblea" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Resumen para la asamblea" })).toBeVisible();
    const href = await page.getByRole("link", { name: "Descargar en PDF" }).getAttribute("href");
    const pdf = await page.request.get(href ?? "");
    expect(pdf.headers()["content-type"]).toBe("application/pdf");
    expect(pdf.headers()["content-disposition"]).toContain("resumen-asamblea-");
    await expect(page.getByText("Viviendas que más reservan")).toHaveCount(0);
  });

  test("la conserjería no los ve", async ({ page }) => {
    await actAs(page, { role: "concierge" });
    await page.goto("/indicadores");
    await expect(page.getByRole("heading", { level: 1, name: config.labels.indicators })).toHaveCount(0);
    await expect(page.getByRole("link", { name: config.labels.indicators })).toHaveCount(0);
    expect((await page.request.get("/indicadores/asamblea/pdf")).status()).toBe(404);
  });
});
