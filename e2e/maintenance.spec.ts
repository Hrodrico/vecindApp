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
      await page.goto("/solicitudes/mantencion");
      await page.getByRole("link", { name: "Reportar un problema" }).click();
      await page.getByLabel("¿Qué pasa?").fill(common);
      await page.getByLabel("Categoría").selectOption({ label: category });
      // * Una foto real: el navegador la comprime y el servidor la guarda en el bucket de mantención.
      await page.getByLabel("Agregar fotos").setInputFiles("public/logos/santa-herminia-mark.png");
      await page.getByRole("button", { name: "Enviar reporte" }).click();
      await expect(notification(page, `Solicitud enviada: ${common}.`)).toBeVisible();
      await expect(page.getByRole("heading", { level: 1, name: common })).toBeVisible();
      const photo = page.getByRole("img", { name: `Foto 1 de 1: ${common}` }).first();
      await expect(photo).toBeVisible();
      const response = await page.request.get((await photo.getAttribute("src")) ?? "");
      expect(response.headers()["content-type"]).toMatch(/^image\/(webp|jpeg)$/);
      const commonUrl = page.url();

      await page.goto("/solicitudes/mantencion/reportar");
      await page.getByLabel(/En una vivienda/).check();
      await page.getByLabel("¿Qué pasa?").fill(privateTitle);
      await page.getByLabel("Categoría").selectOption({ label: category });
      await page.getByRole("button", { name: "Enviar reporte" }).click();
      await expect(page.getByRole("heading", { level: 1, name: privateTitle })).toBeVisible();

      // * Otro vecino ve la común, pero no la de esa vivienda.
      await actAs(page, { role: "resident", unitId: other.id });
      await page.goto("/solicitudes/mantencion");
      const list = page.getByRole("list", { name: "Solicitudes" });
      await expect(list.getByRole("link", { name: new RegExp(common) })).toBeVisible();
      await expect(list.getByRole("link", { name: new RegExp(privateTitle) })).toHaveCount(0);
      // * Ni sabe quién la reportó (evita conflictos entre vecinos).
      await page.goto(commonUrl);
      await expect(page.getByRole("heading", { level: 1, name: common })).toBeVisible();
      await expect(page.getByText(/Reportó:/)).toHaveCount(0);

      // * La administración la resuelve con proveedor y costo.
      await actAs(page, { role: "admin" });
      await page.goto(commonUrl);
      await expect(page.getByText(/Reportó: \S/)).toBeVisible();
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

      // * Y sube una foto del trabajo hecho (bucket privado, solo la gestión).
      await page.getByRole("button", { name: `Gestionar "${common}"` }).click();
      await page.getByRole("button", { name: "Fotos del trabajo hecho" }).click();
      await page
        .getByRole("region", { name: "Fotos del trabajo hecho" })
        .getByLabel("Elegir fotos")
        .setInputFiles("public/logos/santa-herminia-mark.png");
      await page.getByRole("button", { name: "Subir 1 foto" }).click();
      await expect(notification(page, "Se agregó 1 foto.")).toBeVisible();

      // * Quien la reportó ve el avance con la nota y el después, pero no el proveedor ni el costo.
      await actAs(page, { role: "resident", unitId: unit.id });
      await page.goto(commonUrl);
      await expect(page.getByRole("list", { name: "Historial" })).toContainText("Se cambió el basurero");
      await expect(page.getByText(/Proveedor Demo/)).toHaveCount(0);
      await expect(page.getByRole("img", { name: `Foto 1 de 1: trabajo hecho en ${common}` }).first()).toBeVisible();

      // * Dice que no quedó bien: se reabre con su comentario.
      await page.getByText("No, sigue el problema").click();
      await page.getByLabel(/¿Qué sigue pasando\?/).fill("Sigue roto por abajo");
      await page.getByRole("button", { name: "Reabrir la solicitud" }).click();
      await expect(notification(page, "se reabrió")).toBeVisible();
      await expect(page.getByRole("list", { name: "Historial" })).toContainText("Sigue roto por abajo");
      await expect(page.getByRole("heading", { name: "¿Quedó resuelto?" })).toHaveCount(0);
    },
  );

  test("otro vecino se suma, quien reportó pregunta, edita y la retira", async ({ page }, testInfo) => {
    const index = testInfo.project.name === "mobile" ? 0 : 1;
    const tag = index === 0 ? "Movil" : "Escritorio";
    const unit = demo.units[28 + index];
    const other = demo.units[36 + index];
    const title = `Reja suelta ${tag}`;

    await actAs(page, { role: "resident", unitId: unit.id });
    await page.goto("/solicitudes/mantencion/reportar");
    await page.getByLabel("¿Qué pasa?").fill(title);
    await page.getByLabel("Categoría").selectOption({ label: config.maintenance.categories[0].label });
    await page.getByRole("button", { name: "Enviar reporte" }).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    const url = page.url();

    // * Pregunta a la gestión.
    await page.getByLabel("Escribe una pregunta o respuesta").fill("¿Cuándo la revisan?");
    await page.getByRole("button", { name: "Enviar" }).click();
    await expect(page.getByRole("list", { name: "Preguntas y respuestas" })).toContainText("¿Cuándo la revisan?");

    // * Otro vecino, en vez de reportarla de nuevo, se suma; no puede preguntar en una ajena.
    await actAs(page, { role: "resident", unitId: other.id });
    await page.goto(url);
    await page.getByRole("button", { name: "A mí también me pasa" }).click();
    await expect(notification(page, "Sumaste tu apoyo")).toBeVisible();
    await expect(page.getByRole("button", { name: "A mí también me pasa" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByLabel("Escribe una pregunta o respuesta")).toHaveCount(0);

    // * Quien reportó la corrige y luego la retira.
    await actAs(page, { role: "resident", unitId: unit.id });
    await page.goto(url);
    await expect(page.getByText("A 1 vecino más le pasa")).toBeVisible();
    await page.getByRole("button", { name: `Opciones de "${title}"` }).click();
    await page.getByRole("button", { name: "Editar" }).click();
    await page.getByRole("region", { name: "Editar" }).getByLabel("¿Qué pasa?").fill(`${title} del pasaje`);
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(notification(page, `Solicitud corregida: ${title} del pasaje.`)).toBeVisible();
    await page.getByRole("button", { name: `Opciones de "${title} del pasaje"` }).click();
    await page.getByRole("button", { name: "Retirar", exact: true }).click();
    await page.getByRole("button", { name: "Retirar la solicitud" }).click();
    await expect(page.getByRole("list", { name: "Historial" })).toContainText("Retirada por quien la reportó.");
  });
});
