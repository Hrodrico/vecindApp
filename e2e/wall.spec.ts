import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { PAGE_SIZE } from "../src/lib/pagination";
import { CRITICAL } from "./env";
import { actAs } from "./session";
import { config, demo, goToSection, notification } from "./site";

/**
 * * Móvil y escritorio corren en paralelo contra el mismo almacenamiento en memoria: cada proyecto
 * * usa sus propios títulos y viviendas.
 */
function fixtureFor(projectName: string) {
  const index = projectName === "mobile" ? 0 : 1;
  return { tag: projectName === "mobile" ? "Movil" : "Escritorio", unit: demo.units[45 + index] };
}

test.describe("muro", () => {
  test.skip(!config.modules.wall, "El condominio no tiene el muro.");

  test(
    "el comité publica con foto; un vecino da me gusta, comenta y borra su comentario",
    { tag: CRITICAL },
    async ({ page }, testInfo) => {
      const { tag, unit } = fixtureFor(testInfo.project.name);
      const title = `Adornos ${tag}`;
      await actAs(page, { role: "committee" });
      await page.goto("/");
      await goToSection(page, config.labels.wall);
      await expect(page).toHaveURL(/\/muro$/);

      await page.getByText("Nueva publicación").click();
      await page.getByLabel("Título").fill(title);
      // * La barra de formato pone las marcas de WhatsApp alrededor de lo seleccionado.
      const body = page.getByLabel(/^Texto/);
      await body.fill("La conserjería ya está con adornos.");
      await body.evaluate((area: HTMLTextAreaElement) => {
        const start = area.value.indexOf("adornos");
        area.setSelectionRange(start, start + "adornos".length);
      });
      // * En el celular, los botones de formato están tras los tres puntos.
      const more = page.getByRole("button", { name: "Formato" });
      if (await more.isVisible()) await more.click();
      await page.getByRole("button", { name: "Negrita" }).click();
      await expect(body).toHaveValue("La conserjería ya está con *adornos*.");
      // * Un PNG real: el navegador lo comprime (WebP) antes de subirlo y el servidor lo valida.
      await page.getByLabel("Agregar fotos").setInputFiles("public/logos/santa-herminia-mark.png");
      await expect(page.getByRole("img", { name: "Foto 1", exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Publicar" }).click();
      await expect(notification(page, "Publicado en el muro.")).toBeVisible();

      // * En el muro aparece como tarjeta; al tocarla se abre completa.
      const grid = page.getByRole("list", { name: "Publicaciones" });
      const cover = grid.getByRole("img", { name: `Foto de ${title}` });
      await expect(cover).toBeVisible();
      // * La grilla usa la miniatura, que pesa menos que la foto.
      const thumbSrc = await cover.getAttribute("src");
      expect(thumbSrc).toMatch(/\/miniatura$/);
      const [thumb, full] = await Promise.all([
        page.request.get(thumbSrc!),
        page.request.get(thumbSrc!.replace(/\/miniatura$/, "")),
      ]);
      expect(thumb.headers()["content-type"]).toBe("image/webp");
      expect((await thumb.body()).length).toBeLessThanOrEqual((await full.body()).length);
      await grid.getByRole("link", { name: title }).click();
      await expect(page).toHaveURL(/\/muro\/[\w-]+$/);
      const post = page.getByRole("article", { name: title });
      await expect(post.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(post).toContainText("Comité");
      await expect(post.locator("strong")).toHaveText("adornos");

      // * Su autor la edita: el título y el texto cambian; las fotos se mantienen.
      await post.getByRole("button", { name: `Opciones de la publicación "${title}"` }).click();
      await post.getByRole("link", { name: "Editar" }).click();
      await expect(page.getByRole("heading", { name: "Editar publicación" })).toBeVisible();
      await page.getByRole("textbox", { name: /^Texto/ }).fill("La conserjería ya está con **adornos navideños**.");
      await page.getByRole("button", { name: "Guardar cambios" }).click();
      // * Redirige a la publicación: el aviso sobrevive a la navegación (lib/flash.ts).
      await expect(notification(page, "Cambios guardados.")).toBeVisible();
      await expect(post.locator("strong")).toHaveText("adornos navideños");
      const postUrl = page.url();
      const photo = post.getByRole("img", { name: `Foto 1 de 1: ${title}` }).first();
      await expect(photo).toBeVisible();
      const src = await photo.getAttribute("src");
      const response = await page.request.get(src ?? "");
      expect(response.headers()["content-type"]).toBe("image/webp");

      // * Como vecino de otra casa.
      await actAs(page, { role: "resident", unitId: unit.id });
      await page.goto("/muro");
      await expect(page.getByText("Nueva publicación")).toHaveCount(0);
      // * El me gusta se da desde la tarjeta sin abrir la publicación.
      const tile = page.getByRole("list", { name: "Publicaciones" }).getByRole("listitem").filter({ hasText: title });
      /**
       * ! El test del paginador publica en paralelo en la misma memoria y puede dejar esta publicación en la página
       * ! siguiente: se busca página por página.
       */
      const next = page.getByRole("navigation", { name: "Páginas" }).getByRole("link", { name: "Página siguiente" });
      await expect(page.getByRole("list", { name: "Publicaciones" }).getByRole("listitem").first()).toBeVisible();
      for (let pageNumber = 2; !(await tile.isVisible()) && (await next.isVisible()); pageNumber++) {
        await next.click();
        await expect(page).toHaveURL(new RegExp(`pagina=${pageNumber}`));
        await expect(page.getByRole("status").filter({ hasText: "Cargando publicaciones…" })).toHaveCount(0);
      }
      await tile.getByRole("button", { name: "Me gusta (0)" }).click();
      await expect(tile.getByRole("button", { name: "Me gusta (1)" })).toHaveAttribute("aria-pressed", "true");
      // * El me gusta no abre la publicación: sigue en el muro (en la página donde estaba).
      await expect(page).toHaveURL(/\/muro(\?pagina=\d+)?$/);
      const seen = page.getByRole("article", { name: title });
      // * El número cambia al tocar, antes de que el servidor lo guarde: se abre la publicación hasta verlo guardado.
      await expect(async () => {
        await page.goto(postUrl);
        await expect(seen.getByRole("button", { name: "Me gusta (1)" })).toBeVisible({ timeout: 2000 });
      }).toPass({ timeout: 15000 });
      // * Un vecino no tiene acciones sobre una publicación ajena: no ve el menú ⋮.
      await expect(seen.getByRole("button", { name: /^Opciones de la publicación/ })).toHaveCount(0);

      // * En la publicación sigue marcado y ahí se quita.
      await seen.getByRole("button", { name: "Me gusta (1)" }).click();
      await expect(seen.getByRole("button", { name: "Me gusta (0)" })).toHaveAttribute("aria-pressed", "false");

      await seen.getByLabel("Escribe un comentario").fill(`Qué lindo ${tag}`);
      await seen.getByRole("button", { name: "Comentar" }).click();
      const comments = seen.getByRole("list", { name: "Comentarios" });
      await expect(comments).toContainText(`Qué lindo ${tag}`);
      // * En el muro no se muestra la casa de quien escribe.
      await expect(comments).not.toContainText(unit.label);
      await expect(comments).toContainText("Vecino");

      await comments.getByRole("button", { name: /^Borrar el comentario de/ }).click();
      await expect(notification(page, "Comentario borrado.")).toBeVisible();
      await expect(seen.getByRole("list", { name: "Comentarios" })).toHaveCount(0);

      // * Una familia pide sacar la foto: la administración (no es la autora) la quita y la publicación sigue.
      await actAs(page, { role: "admin" });
      await page.goto(postUrl);
      const moderated = page.getByRole("article", { name: title });
      const options = moderated.getByRole("button", { name: `Opciones de la publicación "${title}"` });
      await options.click();
      const removedSrc = thumbSrc!.replace(/\/miniatura$/, "");
      expect((await page.request.get(removedSrc)).status()).toBe(200);
      await moderated.getByRole("button", { name: "Quitar fotos" }).click();
      await moderated.getByRole("checkbox", { name: /Foto 1$/ }).check();
      await moderated.getByRole("button", { name: "Quitar 1 foto" }).click();
      await expect(moderated.getByRole("img", { name: `Foto 1 de 1: ${title}` })).toHaveCount(0);
      // * Ya no se entrega, ni la foto ni su miniatura.
      expect((await page.request.get(removedSrc)).status()).toBe(404);
      expect((await page.request.get(thumbSrc!)).status()).toBe(404);
      await expect(moderated.getByRole("heading", { level: 1, name: title })).toBeVisible();

      // * Y agrega dos (ej: el autor las olvidó): se comprimen en el navegador y quedan en la publicación.
      await options.click();
      await moderated.getByRole("button", { name: "Agregar fotos" }).click();
      const panel = moderated.getByRole("region", { name: "Agregar fotos" });
      const png = await readFile("public/logos/santa-herminia-mark.png");
      await panel.getByLabel("Elegir fotos").setInputFiles([
        { name: "a.png", mimeType: "image/png", buffer: png },
        { name: "b.png", mimeType: "image/png", buffer: png },
      ]);
      await panel.getByRole("button", { name: "Subir 2 fotos" }).click();
      await expect(notification(page, "Se agregaron 2 fotos.")).toBeVisible();
      const second = moderated.getByRole("button", { name: `Ver imagen 2: Foto 2 de 2: ${title}` });
      await expect(second).toBeVisible();

      // * Y las ordena: la segunda pasa a ser la primera (la portada).
      const secondSrc = await second.locator("img").getAttribute("src");
      await options.click();
      await moderated.getByRole("button", { name: "Ordenar fotos" }).click();
      const order = moderated.getByRole("region", { name: "Ordenar fotos" });
      await order.getByRole("button", { name: "Subir la foto de la posición 2" }).click();
      await order.getByRole("button", { name: "Guardar orden" }).click();
      await expect(notification(page, "Orden guardado.")).toBeVisible();
      // * La portada puede mostrarse con la foto o con su miniatura: se compara la foto, sin "/miniatura".
      const secondPhoto = (secondSrc ?? "").replace(/\/miniatura$/, "");
      await expect(moderated.getByRole("img", { name: `Foto 1 de 2: ${title}` }).first()).toHaveAttribute(
        "src",
        new RegExp(`^${secondPhoto}(/miniatura)?$`),
      );
    },
  );

  test("el encargado de eventos anuncia el próximo evento y el vecino puede ocultarlo", async ({ page }, testInfo) => {
    const { tag, unit } = fixtureFor(testInfo.project.name);
    const title = `Navidad ${tag}`;
    await actAs(page, { role: "events", unitId: unit.id });
    await page.goto("/muro/proximo-evento");

    // * Plegado si ya hay un evento anunciado (otro proyecto del mismo test).
    const disclosure = page.locator("details").filter({ hasText: "Anunciar un evento" });
    await expect(disclosure).toBeVisible();
    if ((await disclosure.getAttribute("open")) === null) await disclosure.locator("summary").click();
    await page.getByLabel("Evento", { exact: true }).fill(title);
    // * El evento parte hoy, el primer día que se puede elegir.
    await page.getByLabel("Fecha", { exact: true }).click();
    await page.getByRole("dialog", { name: "Elegir el día" }).getByRole("button", { name: "Hoy", exact: true }).click();
    await page.getByLabel(/^Hora/).fill("23:30");
    await page.getByLabel(/^Lugar/).fill("Plaza");
    await page.getByLabel(/^Enlace/).fill("https://forms.example.com/navidad");
    await page.getByRole("button", { name: "Anunciar en el inicio" }).click();
    await expect(notification(page, "publicado en el inicio")).toBeVisible();
    await expect(disclosure).not.toHaveAttribute("open");

    await actAs(page, { role: "resident", unitId: unit.id });
    await page.goto("/");
    const card = page.getByRole("region", { name: title });
    await expect(card).toContainText("Plaza");
    await expect(card.getByRole("link", { name: "Inscribirse o más información" })).toHaveAttribute(
      "href",
      "https://forms.example.com/navidad",
    );
    await card.getByRole("button", { name: `Ocultar el aviso de ${title}` }).click();
    await expect(page.getByRole("region", { name: title })).toHaveCount(0);
  });

  for (const path of ["/muro/etiquetas", "/muro/proximo-evento"]) {
    test(`un vecino no entra a ${path}`, async ({ page }) => {
      await actAs(page, { role: "resident" });
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
    });
  }

  test("el comité mantiene las etiquetas: crea, renombra, desactiva y elimina", async ({ page }, testInfo) => {
    const { tag } = fixtureFor(testInfo.project.name);
    // * Un nombre por intento: si uno falla a medias, su etiqueta queda en memoria y el reintento chocaría con ella.
    const name = `Fiestas ${tag} ${testInfo.retry}`;
    await actAs(page, { role: "committee" });
    await page.goto("/muro/etiquetas");
    await page.getByLabel("Nueva etiqueta").fill(name);
    await page.getByRole("button", { name: "Crear" }).click();
    await expect(notification(page, "creada")).toBeVisible();

    const list = page.getByRole("list", { name: "Etiquetas" });
    await list.getByLabel(`Editar el nombre de ${name}`).click();
    await list.getByLabel(`Nuevo nombre de ${name}`).fill(`${name} Patrias`);
    await list.getByRole("button", { name: "Guardar" }).click();
    await expect(notification(page, "ahora se llama")).toBeVisible();

    const renamed = `${name} Patrias`;
    await list.getByRole("button", { name: `Desactivar la etiqueta ${renamed}` }).click();
    await expect(list.getByRole("button", { name: `Activar la etiqueta ${renamed}` })).toBeVisible();

    await list.getByLabel(`Eliminar la etiqueta ${renamed}`).click();
    await expect(list).toContainText("Ninguna publicación la usa.");
    await list.getByRole("button", { name: "Eliminar etiqueta" }).click();
    await expect(notification(page, "se eliminó")).toBeVisible();
    await expect(page.getByText(renamed, { exact: true })).toHaveCount(0);
  });
});

test.describe("muro paginado", () => {
  test.skip(!config.modules.wall, "El condominio no tiene el muro.");

  test("muestra las publicaciones de a una página y el autor la borra desde su página", async ({ page }, testInfo) => {
    const { tag } = fixtureFor(testInfo.project.name);
    await actAs(page, { role: "committee" });
    await page.goto("/muro");
    // * Más publicaciones que las de una página, para que aparezca el paginador.
    for (let i = 1; i <= PAGE_SIZE.grid + 1; i++) {
      await page.getByText("Nueva publicación").click();
      await page.getByLabel("Título").fill(`Pagina ${tag} ${i}`);
      await page.getByRole("button", { name: "Publicar" }).click();
      await expect(notification(page, "Publicado en el muro.")).toBeVisible();
      await page.goto("/muro");
    }
    await expect(page.getByRole("list", { name: "Publicaciones" }).getByRole("listitem")).toHaveCount(PAGE_SIZE.grid);
    // * Mientras carga la otra página, la grilla muestra su esqueleto (se retrasa la respuesta para verlo).
    await page.route(/\/muro\?pagina=2/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      await route.continue();
    });
    await page.getByRole("navigation", { name: "Páginas" }).getByRole("link", { name: "Página siguiente" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Cargando publicaciones…" })).toBeVisible();
    await expect(page).toHaveURL(/pagina=2/);
    await expect(page.getByRole("list", { name: "Publicaciones" })).toBeVisible();
    await page.unroute(/\/muro\?pagina=2/);

    await page.goto("/muro");
    const last = `Pagina ${tag} ${PAGE_SIZE.grid + 1}`;
    await page.getByRole("link", { name: last }).click();
    await page.getByRole("button", { name: `Opciones de la publicación "${last}"` }).click();
    await page.getByRole("button", { name: "Borrar publicación" }).click();
    await page.getByRole("button", { name: "Sí, borrar" }).click();
    await expect(notification(page, "Publicación borrada.")).toBeVisible();
    await expect(page).toHaveURL(/\/muro$/);
    await expect(page.getByRole("link", { name: last })).toHaveCount(0);
  });
});
