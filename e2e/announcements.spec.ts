import { expect, test, type Page } from "@playwright/test";
import { CRITICAL } from "./env";
import { actAs } from "./session";
import { config, demo, goToSection, notification } from "./site";

/** Móvil y escritorio comparten el almacenamiento: cada uno con sus títulos y viviendas. */
function fixtureFor(projectName: string) {
  const mobile = projectName === "mobile";
  return { tag: mobile ? "Movil" : "Escritorio", unit: demo.units[mobile ? 41 : 42], other: demo.units[43] };
}

/** Un PDF mínimo: el servidor lo reconoce por su contenido. */
const pdf = { name: "Citación año 2027.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n") };

async function openComposer(page: Page) {
  await page.goto("/avisos");
  await page.getByRole("link", { name: "Publicar un aviso" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Publicar un aviso" })).toBeVisible();
}

/** ! La página anterior sigue en el HTML, oculta, con los mismos tipos en su filtro: se busca la opción visible. */
const chooseKind = (page: Page, name: string) =>
  page.locator("label").filter({ hasText: name }).filter({ visible: true }).click();

test.describe("avisos", () => {
  test.skip(!config.modules.announcements, "El condominio no tiene avisos.");

  test(
    "la caseta publica un corte con foto; el vecino llega desde el inicio y al abrirlo queda leído",
    { tag: CRITICAL },
    async ({ page }, testInfo) => {
      const { tag, unit } = fixtureFor(testInfo.project.name);
      const resident = demo.residents.find((person) => person.unitId === unit.id)!;
      const title = `Corte de agua ${tag}`;
      await actAs(page, { role: "concierge" });
      await openComposer(page);
      await chooseKind(page, "Cortes y seguridad");
      await page.getByRole("button", { name: "Corte de agua" }).click();
      await page.getByRole("textbox", { name: "Título" }).fill(title);
      await page.getByLabel("Hasta las").fill("18:00");
      await page.getByLabel("Agregar fotos").setInputFiles("public/logos/santa-herminia-mark.png");
      await page.getByRole("button", { name: "Publicar aviso" }).click();
      await expect(notification(page, "Aviso publicado.")).toBeVisible();
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(page.getByRole("article", { name: title }).getByText("Hoy, hasta las 18:00")).toBeVisible();
      await expect(page.getByRole("heading", { name: /Aún no lo lee nadie/ })).toBeVisible();
      // * Se abre recién publicado (`?publicado=1`) y sigue sin leer.
      const url = page.url().split("?")[0];

      // * A quien lo publica también le llega, sin leer, para ver cómo lo reciben todos.
      await page.goto("/notificaciones?estado=no-leidas");
      await page
        .getByRole("main")
        .getByRole("link")
        .or(page.getByRole("main").getByRole("button"))
        .filter({ hasText: title })
        .click();
      await expect(page).toHaveURL(url);
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();

      await actAs(page, { role: "resident", unitId: unit.id });
      await page.goto("/");
      // * El inicio muestra solo el más importante, que puede ser el de otro test en paralelo: se sigue a la lista.
      const home = page.getByRole("region", { name: "Avisos" });
      await expect(home.getByRole("article")).toHaveCount(1);
      await home.getByRole("link", { name: /^Ver / }).click();
      const card = page.getByRole("list", { name: "Avisos" }).getByRole("article").filter({ hasText: title });
      await expect(card.getByText("Nuevo")).toBeVisible();
      await card.getByRole("link", { name: title }).click();
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      const photo = page.getByRole("img", { name: `Foto 1 de 1: ${title}` }).first();
      const response = await page.request.get((await photo.getAttribute("src"))!);
      expect(response.headers()["content-type"]).toBe("image/webp");
      // * El vecino sabe qué perfil lo publicó, y nada de la lectura de los demás.
      await expect(page.getByRole("article", { name: title }).getByText(/viviendas$/)).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Ya terminó" })).toHaveCount(0);
      await expect(async () => {
        await page.goto("/avisos");
        await expect(card).toBeVisible();
        await expect(card.getByText("Nuevo")).toHaveCount(0, { timeout: 1000 });
      }).toPass();

      // * La caseta ve solo cuántas viviendas; el super administrador, además quiénes.
      await actAs(page, { role: "concierge" });
      await page.goto(url);
      await expect(page.getByRole("heading", { name: /^Lo ley/ })).toBeVisible();
      await expect(page.getByText(/Ver quiénes lo leyeron/)).toHaveCount(0);
      await actAs(page, { role: "superadmin" });
      await page.goto(url);
      await page.getByText(/Ver quiénes lo leyeron/).click();
      await expect(page.getByRole("list", { name: "Quiénes lo leyeron" })).toContainText(resident.name);

      // * Al terminar sale de los vigentes y queda en los anteriores.
      await actAs(page, { role: "concierge" });
      await page.goto(url);
      await page.getByRole("button", { name: "Ya terminó" }).click();
      await expect(page.getByRole("button", { name: "Volver a mostrar" })).toBeVisible();
      await page.goto("/avisos?estado=anteriores");
      await expect(page.getByRole("list", { name: "Avisos" })).toContainText(title);
    },
  );

  test("la administración manda un comunicado con PDF a una vivienda; las demás no lo ven", async ({
    page,
  }, testInfo) => {
    const { tag, unit, other } = fixtureFor(testInfo.project.name);
    const title = `Citación ${tag}`;
    await actAs(page, { role: "admin" });
    await openComposer(page);
    await chooseKind(page, "Comunicado");
    await page.getByRole("textbox", { name: "Título" }).fill(title);
    await page.getByLabel("Agregar imagen o PDF").setInputFiles("public/logos/santa-herminia-mark.png");
    await page.getByLabel("Agregar imagen o PDF").setInputFiles(pdf);
    await page.getByText("A quién y hasta cuándo").click();
    await page.getByText("Solo a algunas viviendas").click();
    await page.getByRole("combobox", { name: "Agregar una vivienda" }).fill(unit.label);
    await page.getByRole("listbox").getByRole("option", { name: unit.label, exact: true }).click();
    await page.getByRole("button", { name: "Publicar aviso" }).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    const url = page.url();

    await actAs(page, { role: "resident", unitId: unit.id });
    await page.goto(url);
    const link = page.getByRole("link", { name: /Citación año 2027\.pdf/ });
    await expect(link).toBeVisible();
    await expect(page.getByRole("img", { name: `Foto 1 de 1: ${title}` }).first()).toBeVisible();
    const href = (await link.getAttribute("href"))!;
    const file = await page.request.get(href);
    expect(file.headers()["content-type"]).toBe("application/pdf");
    expect(file.headers()["content-disposition"]).toContain("attachment");

    await actAs(page, { role: "resident", unitId: other.id });
    await page.goto(url);
    await expect(page.getByText("Este aviso ya no está disponible")).toBeVisible();
    expect((await page.request.get(href)).status()).toBe(404);

    // * Corregir y borrar.
    await actAs(page, { role: "admin" });
    await page.goto(url);
    await page.getByRole("button", { name: `Opciones del aviso "${title}"` }).click();
    await page.getByRole("link", { name: "Editar" }).click();
    await page.getByRole("textbox", { name: "Título" }).fill(`${title} corregida`);
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(notification(page, "Cambios guardados.")).toBeVisible();
    await page.getByRole("button", { name: `Opciones del aviso "${title} corregida"` }).click();
    await page.getByRole("button", { name: "Borrar aviso" }).click();
    await page.getByRole("button", { name: "Sí, borrar" }).click();
    await expect(notification(page, "Aviso borrado.")).toBeVisible();
    await expect(page).toHaveURL(/\/avisos$/);
    await expect(page.getByRole("link", { name: `${title} corregida` })).toHaveCount(0);
  });

  test("la caseta deja escrito un aviso rápido y lo publica con un toque", async ({ page }, testInfo) => {
    const { tag } = fixtureFor(testInfo.project.name);
    const title = `Portón abierto ${tag}`;
    await actAs(page, { role: "concierge" });
    await page.goto("/avisos");
    await page.getByRole("link", { name: /avisos rápidos$/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Avisos rápidos" })).toBeVisible();
    await page.getByRole("heading", { name: "Agregar aviso rápido" }).click();
    await page.getByRole("textbox", { name: "Título" }).fill(title);
    await page.getByRole("combobox", { name: "Se ve" }).selectOption({ label: "Hasta mañana" });
    await page.getByRole("button", { name: "Agregar aviso rápido" }).click();
    await expect(notification(page, `Aviso rápido "${title}" agregado.`)).toBeVisible();
    await expect(page.getByRole("article", { name: title }).getByText("Hasta mañana")).toBeVisible();

    await page.getByRole("link", { name: `Volver a ${config.labels.announcements}` }).click();
    await page.getByRole("link", { name: title }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Publicar un aviso" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Título" })).toHaveValue(title);
    // * Next.js guarda la página que se deja: al volver, parte lleno otra vez, no con lo que se escribió.
    await page.getByRole("textbox", { name: "Título" }).fill("Escrito a mano");
    await page.getByRole("link", { name: `Volver a ${config.labels.announcements}` }).click();
    await page.getByRole("link", { name: title }).click();
    await expect(page.getByRole("textbox", { name: "Título" })).toHaveValue(title);
    await page.getByRole("button", { name: "Publicar aviso" }).click();
    await expect(notification(page, "Aviso publicado.")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();

    // * Borrarlo no toca el aviso ya publicado.
    await page.goto("/avisos/rapidos");
    await page.getByRole("button", { name: `Opciones de "${title}"` }).click();
    await page.getByRole("button", { name: "Borrar", exact: true }).click();
    await page.getByRole("button", { name: "Sí, borrar" }).click();
    await expect(notification(page, "Aviso rápido borrado.")).toBeVisible();
    await expect(page.getByRole("article", { name: title })).toHaveCount(0);
  });

  test("el vecino no publica", async ({ page }) => {
    await actAs(page, { role: "resident" });
    await page.goto("/");
    await goToSection(page, config.labels.announcements);
    await expect(page.getByRole("list", { name: "Avisos" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Publicar un aviso" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Avisos rápidos" })).toHaveCount(0);
    await page.goto("/avisos/nuevo");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Publicar aviso" })).toHaveCount(0);
  });
});
