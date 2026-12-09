import { expect, test, type Page } from "@playwright/test";
import { actAs } from "./session";
import { config, demo, notification } from "./site";

/**
 * * Móvil y escritorio corren en paralelo contra el mismo almacenamiento en memoria: cada proyecto usa su
 * * vivienda y sus títulos. Otros specs también publican en el muro, así que nunca se cuentan las
 * * notificaciones: se busca cada una por su título.
 */
function fixtureFor(projectName: string) {
  const mobile = projectName === "mobile";
  return {
    tag: mobile ? "Movil" : "Escritorio",
    unit: demo.units[mobile ? 44 : 49],
    // * Otra vivienda para la que silencia el muro: las dos pruebas pueden correr a la vez.
    mutedUnit: demo.units[mobile ? 24 : 25],
  };
}

async function publish(page: Page, title: string, notify: boolean) {
  await page.goto("/muro");
  await page.getByText("Nueva publicación").click();
  await page.getByLabel("Título").fill(title);
  await page.getByLabel(/^Texto/).fill("Aviso de prueba.");
  const checkbox = page.getByRole("checkbox", { name: /Avisar a todos/ });
  await expect(checkbox).toBeChecked();
  if (!notify) await checkbox.uncheck();
  await page.getByRole("button", { name: "Publicar" }).click();
  await expect(notification(page, "Publicado en el muro.")).toBeVisible();
}

test.describe("notificaciones", () => {
  test.skip(!config.modules.wall, "El condominio no tiene el muro.");

  test("una publicación con aviso llega a la campana; al abrirla queda leída", async ({ page }, testInfo) => {
    const { tag, unit } = fixtureFor(testInfo.project.name);
    const loud = `Corte de agua ${tag}`;
    const quiet = `Fotos del asado ${tag}`;

    await actAs(page, { role: "committee" });
    await publish(page, loud, true);
    await publish(page, quiet, false);

    await actAs(page, { role: "resident", unitId: unit.id });
    await page.goto("/");
    const bell = page.getByRole("link", { name: /^Notificaciones, \d+ sin leer$/ });
    await expect(bell).toBeVisible();
    await bell.click();
    await expect(page).toHaveURL(/\/notificaciones$/);

    const list = page.getByRole("list", { name: "Notificaciones" });
    const item = list.getByRole("button", { name: new RegExp(`No leída: Nueva publicación: ${loud}`) });
    await expect(item).toBeVisible();
    // * Sin "Avisar a todos", la publicación no avisa.
    await expect(list.getByText(`Nueva publicación: ${quiet}`)).toHaveCount(0);

    // * Tocarla lleva a la publicación y la marca como leída.
    await item.click();
    await expect(page).toHaveURL(/\/muro\/[\w-]+$/);
    await expect(page.getByRole("heading", { level: 1, name: loud })).toBeVisible();

    await page.goto("/notificaciones?estado=leidas");
    await expect(
      page.getByRole("list", { name: "Notificaciones" }).getByRole("button", { name: `Nueva publicación: ${loud}` }),
    ).toBeVisible();

    /**
     * * "Marcar todas como leídas": otros specs publican en paralelo, así que no se espera la lista vacía;
     * * basta el aviso (quedan las que lleguen después).
     */
    await page.goto("/notificaciones");
    const markAll = page.getByRole("button", { name: "Marcar todas como leídas" });
    if (await markAll.isVisible()) {
      await markAll.click();
      await expect(notification(page, /como leídas?$/)).toBeVisible();
    }
  });

  test("quien silencia los avisos del muro en Mi Perfil no los recibe", async ({ page }, testInfo) => {
    const { tag, mutedUnit: unit } = fixtureFor(testInfo.project.name);
    const title = `Reunión de comité ${tag}`;

    await actAs(page, { role: "resident", unitId: unit.id });
    await page.goto("/perfil");
    const toggle = page.getByRole("switch", { name: "Avisos del muro" });
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await toggle.click();
    await expect(notification(page, "Avisos del muro apagados")).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-checked", "false");

    await actAs(page, { role: "committee" });
    await publish(page, title, true);

    await actAs(page, { role: "resident", unitId: unit.id });
    await page.goto("/notificaciones");
    await expect(page.getByText(`Nueva publicación: ${title}`)).toHaveCount(0);

    await page.goto("/perfil");
    await page.getByRole("switch", { name: "Avisos del muro" }).click();
    await expect(notification(page, "Avisos del muro encendidos")).toBeVisible();
  });
});
