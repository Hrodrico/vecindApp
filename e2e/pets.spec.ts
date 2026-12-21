import { expect, test } from "@playwright/test";
import { CRITICAL } from "./env";
import { actAs } from "./session";
import { config, demo, notification } from "./site";

/**
 * * Móvil y escritorio corren en paralelo contra el mismo almacenamiento en memoria: cada proyecto registra su
 * * mascota en su propia vivienda, con un nombre que lleva el del proyecto.
 */
function fixtureFor(projectName: string) {
  const mobile = projectName === "mobile";
  return {
    unit: demo.units[mobile ? 48 : 49],
    neighbor: demo.units[mobile ? 46 : 44],
    name: mobile ? "Toby Movil" : "Toby Escritorio",
  };
}

test.describe("censo de mascotas", () => {
  test.skip(!config.modules.pets, "El condominio no tiene el censo de mascotas.");

  test(
    "la vivienda registra su mascota, la reporta perdida, un vecino ve el aviso y la conserjería la marca encontrada",
    { tag: CRITICAL },
    async ({ page }, testInfo) => {
      const { unit, neighbor, name: baseName } = fixtureFor(testInfo.project.name);
      // * Un reintento deja la mascota del intento anterior en la base: otro nombre, para que la búsqueda dé una.
      const name = testInfo.retry ? `${baseName} ${testInfo.retry + 1}` : baseName;

      // * El titular la registra con su foto.
      await actAs(page, { unitId: unit.id });
      await page.goto("/mascotas");
      // * Con mascotas ya registradas (un reintento), el formulario parte cerrado.
      const nameField = page.getByLabel("Nombre");
      await expect(page.getByRole("region", { name: `De ${unit.label}` })).toBeVisible();
      if (!(await nameField.isVisible())) await page.getByText("Agregar mascota").click();
      await nameField.fill(name);
      await page.getByLabel("Tipo").selectOption("dog");
      // * El nacimiento se elige en la grilla de meses, con las flechas del año.
      await page.getByLabel(/^Nacimiento/).click();
      const months = page.getByRole("dialog", { name: "Elegir el mes" });
      await months.getByRole("button", { name: "Año anterior" }).click();
      await months.getByRole("button", { name: "mar", exact: true }).click();
      await expect(page.getByLabel(/^Nacimiento/)).toHaveText(/^Marzo \d{4}$/);
      await page.getByLabel(/^Agregar fotos?$/).setInputFiles("public/logos/santa-herminia-mark.png");
      await expect(page.getByRole("button", { name: "Quitar la foto 1" })).toBeVisible();
      await page.getByRole("button", { name: "Registrar mascota" }).click();
      await expect(notification(page, `${name} quedó en el censo`)).toBeVisible();
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      await expect(page.getByRole("img", { name: `Foto de ${name}` }).first()).toBeVisible();

      // * La reporta perdida: avisa a todo el condominio.
      await page.getByRole("button", { name: `Opciones de ${name}` }).click();
      await page.getByRole("button", { name: "Reportar perdida" }).click();
      await page.getByLabel(/¿Dónde y cuándo\?/).fill("Salió por el portón");
      await page.getByRole("button", { name: "Avisar a todos" }).click();
      await expect(notification(page, `Avisamos a todo el condominio que se perdió ${name}`)).toBeVisible();
      await expect(page.getByText("Perdida", { exact: true }).filter({ visible: true })).toBeVisible();

      // * Un vecino ve el aviso en su inicio y lo oculta con la X.
      await actAs(page, { unitId: neighbor.id });
      await page.goto("/");
      const notice = page.getByRole("article", { name: `Se perdió ${name}` });
      await expect(notice).toContainText("Salió por el portón");
      await notice.getByRole("button", { name: `Ocultar el aviso de ${name}` }).click();
      await expect(notice).toBeHidden();

      // * La conserjería la encuentra en el censo y la marca encontrada.
      await actAs(page, { role: "concierge" });
      await page.goto("/mascotas");
      // * Se reintenta: escrito antes de que la página cargue su JavaScript, el buscador no filtra.
      await expect(async () => {
        await page.getByRole("searchbox").fill(name);
        await expect(page.getByText(/^1 de \d+$/)).toBeVisible({ timeout: 1000 });
      }).toPass();
      // * Filtra por casas: la de la prueba está solo en las de su tipo (interior o exterior).
      const filter = page.getByRole("group", { name: "Filtrar por casas" });
      if (await filter.isVisible()) {
        await filter.getByRole("button", { name: unit.exterior ? "Interiores" : "Exteriores" }).click();
        await expect(page.getByText("Ninguna mascota calza con la búsqueda")).toBeVisible();
        await filter.getByRole("button", { name: unit.exterior ? "Exteriores" : "Interiores" }).click();
        await expect(page.getByText(/^1 de \d+$/)).toBeVisible();
      }
      // * Tocar la foto la agranda sin abrir la ficha.
      await page.getByRole("button", { name: `Ver la foto de ${name}` }).click();
      const viewer = page.getByRole("dialog", { name: new RegExp(`^Fotos de ${name}`) });
      await expect(viewer.getByRole("img", { name: `Foto de ${name}` })).toBeVisible();
      await viewer.getByRole("button", { name: "Cerrar" }).click();
      await expect(viewer).toBeHidden();
      await expect(page).toHaveURL(/\/mascotas$/);
      await page.getByRole("link", { name: new RegExp(name) }).click();
      await page.getByRole("button", { name: "Marcar como encontrada" }).click();
      await expect(notification(page, `${name} quedó como encontrada`)).toBeVisible();
      // * Solo lo visible: Next deja ocultas en la página las rutas ya visitadas (el censo, con otra perdida).
      await expect(page.getByRole("button", { name: "Marcar como encontrada" })).toBeHidden();
      await expect(page.getByText("Perdida", { exact: true }).filter({ visible: true })).toHaveCount(0);
    },
  );
});
