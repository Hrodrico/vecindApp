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
  // * Por defecto avisa a todos: la casilla es para no avisar.
  const checkbox = page.getByRole("checkbox", { name: /No avisar a todos/ });
  await expect(checkbox).not.toBeChecked();
  if (!notify) await checkbox.check();
  await page.getByRole("button", { name: "Publicar" }).click();
  await expect(notification(page, "Publicado en el muro.")).toBeVisible();
}

test.describe("notificaciones", () => {
  test.skip(!config.modules.wall, "El condominio no tiene el muro.");

  test("una publicación con aviso llega a la campana; al abrirla queda leída", async ({ page }, testInfo) => {
    const { tag, unit } = fixtureFor(testInfo.project.name);
    const loud = `Corte de agua ${tag}`;
    const quiet = `Fotos del asado ${tag}`;

    /**
     * * Parte al día: así lo nuevo cabe en la ventana de la campana (las 5 no leídas más recientes), aunque
     * * otros specs publiquen en paralelo.
     */
    await actAs(page, { role: "resident", unitId: unit.id });
    await page.goto("/notificaciones");
    const markAll = page.getByRole("main").getByRole("button", { name: "Marcar todas como leídas" });
    if (await markAll.isVisible()) {
      await markAll.click();
      await expect(notification(page, /como leídas?$/)).toBeVisible();
    }

    await actAs(page, { role: "committee" });
    await publish(page, loud, true);
    await publish(page, quiet, false);

    // * La campana muestra las no leídas en una ventana, sin entrar a la página.
    await actAs(page, { role: "resident", unitId: unit.id });
    await page.goto("/");
    const bell = page.locator('header summary[aria-label^="Notificaciones"]');
    await expect(bell).toHaveAccessibleName(/^Notificaciones, \d+ sin leer$/);
    await bell.click();
    const panel = page.getByRole("group", { name: "Notificaciones sin leer" });
    const preview = panel.getByRole("list", { name: "Últimas sin leer" });
    const item = preview.getByRole("button", { name: new RegExp(`No leída: Nuevo en el muro: ${loud}`) });
    await expect(item).toBeVisible();
    // * Con "No avisar a todos", la publicación no avisa.
    await expect(preview.getByText(`Nuevo en el muro: ${quiet}`)).toHaveCount(0);

    // * Tocarla lleva a la publicación, la marca como leída y cierra la ventana.
    await item.click();
    await expect(page).toHaveURL(/\/muro\/[\w-]+$/);
    await expect(page.getByRole("heading", { level: 1, name: loud })).toBeVisible();
    await expect(panel).toBeHidden();

    // * "Ver todas" lleva a la página, donde queda entre las leídas.
    await bell.click();
    await panel.getByRole("link", { name: "Ver todas" }).click();
    await expect(page).toHaveURL(/\/notificaciones$/);
    await page.getByRole("link", { name: "Leídas", exact: true }).click();
    await expect(
      page.getByRole("list", { name: "Notificaciones" }).getByRole("button", { name: `Nuevo en el muro: ${loud}` }),
    ).toBeVisible();
  });

  test("quien silencia los avisos del muro en Mi Perfil no los recibe", async ({ page }, testInfo) => {
    const { tag, mutedUnit: unit } = fixtureFor(testInfo.project.name);
    const title = `Reunión de comité ${tag}`;

    await actAs(page, { role: "resident", unitId: unit.id });
    await page.goto("/perfil");
    const toggle = page.getByRole("switch", { name: "Publicaciones nuevas del muro" });
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await toggle.click();
    await expect(notification(page, "Publicaciones nuevas del muro apagadas")).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-checked", "false");

    await actAs(page, { role: "committee" });
    await publish(page, title, true);

    await actAs(page, { role: "resident", unitId: unit.id });
    await page.goto("/notificaciones");
    await expect(page.getByText(`Nuevo en el muro: ${title}`)).toHaveCount(0);

    await page.goto("/perfil");
    await page.getByRole("switch", { name: "Publicaciones nuevas del muro" }).click();
    await expect(notification(page, "Publicaciones nuevas del muro encendidas")).toBeVisible();
  });
});
