import { expect, test } from "@playwright/test";
import { actAs } from "./session";
import { config, demo, notification, pickDate } from "./site";

/** Móvil y escritorio comparten el almacenamiento: cada uno con sus textos y vivienda. */
function fixtureFor(projectName: string) {
  const mobile = projectName === "mobile";
  return { tag: mobile ? "Movil" : "Escritorio", unit: demo.units[mobile ? 44 : 45] };
}

test.describe("libro de novedades", () => {
  test.skip(!config.modules.logbook, "El condominio no tiene libro de novedades.");

  test("la caseta anota una novedad y un reclamo, lo corrige y la administración lo responde y cierra", async ({
    page,
  }, testInfo) => {
    const { tag, unit } = fixtureFor(testInfo.project.name);
    const novelty = `Portón abierto ${tag}`;
    const complaint = `Ruidos molestos ${tag}`;
    await actAs(page, { role: "concierge" });
    // * Directo a la página: con el conserje de turno encendido (otro test), el inicio lleva a la caseta a /turno.
    await page.goto("/libro");
    await expect(page.getByRole("heading", { level: 1, name: config.labels.logbook })).toBeVisible();

    const form = page.getByRole("form", { name: "Anotar en el libro" });
    await form.getByRole("textbox", { name: "Actividad" }).fill(novelty);
    await form.getByLabel("Agregar fotos (opcional)").setInputFiles("public/logos/santa-herminia-mark.png");
    await form.getByRole("button", { name: "Anotar novedad" }).click();
    await expect(notification(page, "Novedad anotada.")).toBeVisible();
    const card = page.getByRole("article").filter({ has: page.getByRole("link", { name: novelty }) });
    await expect(card.getByText("1 foto")).toBeVisible();
    await card.getByRole("link", { name: novelty }).click();
    const photo = page.getByRole("img", { name: new RegExp(`Foto 1 de .*${novelty}`) }).first();
    const response = await page.request.get((await photo.getAttribute("src"))!);
    expect(response.headers()["content-type"]).toBe("image/webp");
    await page.goto("/libro");

    await form.locator("label").filter({ hasText: "Reclamo" }).click();
    await form.getByRole("textbox", { name: "Actividad" }).fill(complaint);
    await form.getByRole("combobox", { name: "Vivienda (opcional)" }).fill(unit.label.replace(/\D/g, ""));
    await page
      .getByRole("listbox", { name: "Opciones" })
      .getByRole("option", { name: unit.label, exact: true })
      .click();
    await form.getByRole("button", { name: "Anotar reclamo" }).click();
    await expect(notification(page, "Reclamo anotado.")).toBeVisible();
    const open = page.getByRole("list", { name: "Reclamos abiertos" });
    await expect(open.getByRole("link", { name: complaint })).toBeVisible();

    // * Quien lo anotó lo corrige en su turno y lo anterior queda a la vista.
    await open.getByRole("link", { name: complaint }).click();
    await expect(page.getByRole("heading", { level: 1, name: complaint })).toBeVisible();
    const url = page.url();
    await page.getByRole("button", { name: `Opciones de "${complaint}"` }).click();
    await page.getByRole("button", { name: "Corregir" }).click();
    await page.getByRole("textbox", { name: "Actividad" }).fill(`${complaint} de noche`);
    await page.getByRole("button", { name: "Guardar corrección" }).click();
    await expect(notification(page, "Registro corregido.")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: `${complaint} de noche` })).toBeVisible();
    await expect(page.getByRole("region", { name: "Antes decía" })).toContainText(complaint);
    await expect(page.getByText("Aún sin respuesta de la administración.")).toBeVisible();

    // * A la administración le llega a la campana; lo responde y lo cierra.
    await actAs(page, { role: "admin" });
    await page.goto("/notificaciones");
    await expect(page.getByText(`Reclamo en la caseta: ${complaint}`).filter({ visible: true }).first()).toBeVisible();
    await page.goto(url);
    await page.getByRole("textbox", { name: "Respuesta para la caseta" }).fill(`Se habló con la ${unit.label}`);
    await page.getByRole("button", { name: "Responder y cerrar" }).click();
    await expect(notification(page, "Reclamo cerrado.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Reabrir reclamo" })).toBeVisible();

    // * La caseta lee la respuesta; ya no lo puede corregir quien no lo anotó.
    await actAs(page, { role: "concierge" });
    await page.goto(url);
    await expect(page.getByText(`Se habló con la ${unit.label}`)).toBeVisible();
    await expect(page.getByText("Cerrado", { exact: true })).toBeVisible();
  });

  test("la administración salta a un día puntual con el calendario", async ({ page }) => {
    await actAs(page, { role: "admin" });
    await page.goto("/libro?tipo=reclamos");
    const picker = page.getByRole("heading", { level: 2 }).getByRole("button", { expanded: false });
    const today = (await picker.getAttribute("data-value"))!;
    const weekAgo = new Date(Date.parse(`${today}T12:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10);
    await pickDate(page, picker, weekAgo);
    await expect(page).toHaveURL(new RegExp(`/libro\\?tipo=reclamos&dia=${weekAgo}$`));
    await expect(page.getByRole("heading", { level: 2, name: /^Hoy/ })).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 2 }).getByRole("button", { expanded: false })).toHaveAttribute(
      "data-value",
      weekAgo,
    );
  });

  test("un vecino no ve el libro", async ({ page }, testInfo) => {
    const { unit } = fixtureFor(testInfo.project.name);
    await actAs(page, { role: "resident", unitId: unit.id });
    await page.goto("/");
    // * Se espera el menú: antes está su esqueleto, sin enlaces.
    const navigation = page.getByRole("navigation", { name: "Principal" });
    await expect(navigation.first()).toBeAttached();
    await expect(navigation.getByRole("link", { name: config.labels.logbook })).toHaveCount(0);
    await page.goto("/libro");
    await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
    // * Tampoco sus fotos, aunque tenga el enlace.
    expect((await page.request.get("/libro/fotos/00000000-0000-0000-0000-000000000000")).status()).toBe(404);
    await expect(page.getByRole("form", { name: "Anotar en el libro" })).toHaveCount(0);
  });
});
