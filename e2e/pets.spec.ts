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

const photo = "public/logos/santa-herminia-mark.png";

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
      await page.getByRole("button", { name: "Avisar al condominio que se perdió" }).click();
      await page.getByLabel(/¿Dónde y cuándo\?/).fill("Salió por el portón");
      await page.getByRole("button", { name: "Avisar al condominio", exact: true }).click();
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

  test(
    "la conserjería avisa a la casa de una mascota suelta, la casa responde y otro vecino no se entera",
    { tag: CRITICAL },
    async ({ page }, testInfo) => {
      const mobile = testInfo.project.name === "mobile";
      const pet = (demo.pets ?? []).filter((item) => item.species === "cat")[mobile ? 0 : 1];
      const neighbor = demo.units[mobile ? 46 : 44];
      const title = `Vieron a ${pet.name} fuera de casa`;

      await actAs(page, { role: "concierge" });
      await page.goto("/mascotas");
      const kinds = page.getByRole("group", { name: "Filtrar por tipo" });
      await expect(async () => {
        await kinds.getByRole("button", { name: "Gatos" }).click();
        await expect(page.getByText(/^\d+ de \d+$/)).toBeVisible({ timeout: 1000 });
      }).toPass();
      await page.getByRole("link", { name: new RegExp(`^${pet.name}`) }).click();
      await page.getByRole("button", { name: `Opciones de ${pet.name}` }).click();
      await page.getByRole("button", { name: "Avisar al responsable" }).click();
      await page.getByLabel("¿Qué pasó?").selectOption("loose");
      // * Otra prueba en paralelo puede tener abierto el aviso de un vecino por un gato: no es este.
      const which = page.getByLabel("¿Es la mascota que avisó un residente?");
      if (await which.isVisible()) await which.selectOption("none");
      await page.getByLabel(/¿Dónde\?/).fill("En la plaza");
      await expect(page.getByText("La casa leerá:")).toBeVisible();
      await page
        .getByRole("button", { name: /^(Avisar al responsable|Reemplazar el aviso)$/ })
        .last()
        .click();
      await expect(notification(page, `Avisamos a la casa de ${pet.name}`)).toBeVisible();

      // * Otro vecino no lo ve: diría que la casa está sola.
      await actAs(page, { unitId: neighbor.id });
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByText(title)).toHaveCount(0);

      // * La casa responde desde su inicio.
      await actAs(page, { unitId: pet.unitId });
      await page.goto("/");
      const notice = page.getByRole("article", { name: title });
      await expect(notice).toContainText("En la plaza");
      // * Sin la hora: es una pista de quién avisó.
      await expect(notice).not.toContainText(/\d{2}:\d{2}/);
      await notice.getByRole("button", { name: "Voy en camino" }).click();
      await expect(notification(page, "Avisamos que vas en camino")).toBeVisible();
      await expect(notice).toContainText("va en camino");
      // * "No es la mía" cierra el aviso: se pregunta antes y se puede volver.
      await notice.getByRole("button", { name: "No es la mía" }).click();
      await notice.getByRole("button", { name: "Volver" }).click();
      await notice.getByRole("button", { name: "Ya está en casa" }).click();
      await expect(notification(page, "Gracias por responder")).toBeVisible();
      await expect(notice).toBeHidden();
    },
  );

  test(
    "un vecino avisa de una mascota suelta con foto y nadie ve quién fue; la conserjería avisa a la casa o lo anota",
    { tag: CRITICAL },
    async ({ page }, testInfo) => {
      const mobile = testInfo.project.name === "mobile";
      const place = `Jardín ${testInfo.project.name}`;
      const reporter = demo.units[mobile ? 46 : 44];
      const pet = (demo.pets ?? []).filter((item) => item.species === "cat")[2];

      await actAs(page, { unitId: reporter.id });
      await page.goto("/mascotas?avisar=1");
      const form = page.getByRole("form", { name: "Avisar de una mascota" });
      for (const where of [place, `${place} norte`]) {
        // * Con el título a la vista ya llegó el formulario: antes, este toque cerraba el que venía abierto.
        await expect(page.getByRole("heading", { name: "Vi una mascota suelta" })).toBeVisible();
        if (!(await form.isVisible())) await page.getByRole("heading", { name: "Vi una mascota suelta" }).click();
        await form.getByLabel("¿Qué mascota es?").selectOption("cat");
        await form.getByLabel("¿Dónde?").fill(where);
        await form.locator('input[type="file"]').setInputFiles(photo);
        await expect(form.getByAltText("Foto 1")).toBeVisible();
        await form.getByRole("button", { name: "Enviar aviso" }).click();
        await expect(notification(page, /ya recibió tu aviso/).first()).toBeVisible();
        await expect(form).toBeHidden();
      }
      // * El vecino no ve los avisos, ni el suyo.
      await expect(page.getByRole("heading", { name: /Avisos de residentes/ })).toHaveCount(0);

      // * La conserjería lo ve con su foto, sin quién ni de qué casa.
      await actAs(page, { role: "concierge" });
      await page.goto("/mascotas");
      const reports = page.getByRole("region", { name: /Avisos de residentes/ });
      const report = reports.getByRole("article").filter({ has: page.getByText(place, { exact: true }) });
      await expect(report).toContainText("Gato suelto");
      await expect(report).not.toContainText(reporter.label);
      await expect(report.getByRole("button", { name: "Ver la foto del aviso" })).toBeVisible();
      await report.getByRole("link", { name: "Buscarla en el censo" }).click();
      await expect(page.getByRole("button", { name: "Gatos" })).toHaveAttribute("aria-pressed", "true");

      // * Al avisar a la casa, el aviso del vecino se cierra.
      await page.getByRole("link", { name: new RegExp(`^${pet.name}`) }).click();
      await page.getByRole("button", { name: `Opciones de ${pet.name}` }).click();
      await page.getByRole("button", { name: "Avisar al responsable" }).click();
      const which = page.getByLabel("¿Es la mascota que avisó un residente?");
      const option = which.locator("option").filter({ hasText: new RegExp(`${place}$`) });
      await which.selectOption((await option.getAttribute("value")) ?? "");
      await page.getByLabel("¿Qué pasó?").selectOption("loose");
      await page
        .getByRole("button", { name: /^(Avisar al responsable|Reemplazar el aviso)$/ })
        .last()
        .click();
      await expect(notification(page, `Avisamos a la casa de ${pet.name}`)).toBeVisible();

      // * El otro no está en el censo: pasa al libro con su texto y su foto.
      await page.goto("/mascotas");
      await expect(report).toHaveCount(0);
      const second = reports.getByRole("article").filter({ hasText: `${place} norte` });
      await second.getByRole("link", { name: /anotar en el libro/ }).click();
      await expect(page).toHaveURL(/\/libro/);
      await expect(page.locator("#logbook-notes")).toHaveValue(`Gato suelto. ${place} norte`);
      await expect(page.getByAltText("Foto 1")).toBeVisible();

      // * El aviso sigue abierto hasta guardar la novedad.
      await page.goto("/mascotas");
      await expect(second).toHaveCount(1);
      await second.getByRole("link", { name: /anotar en el libro/ }).click();
      await page.getByRole("textbox", { name: "Actividad" }).fill("Gato sin dueño conocido");
      await page.getByRole("button", { name: "Anotar novedad" }).click();
      await expect(notification(page, "Novedad anotada.")).toBeVisible();
      await page.goto("/mascotas");
      await expect(page.getByRole("heading", { name: "Censo del condominio" })).toBeVisible();
      await expect(second).toHaveCount(0);

      // * Quien avisó sabe qué se hizo, no de quién es.
      await actAs(page, { unitId: reporter.id });
      await page.goto("/notificaciones");
      await expect(
        page
          .getByRole("main")
          .getByText(/Ya se avisó a su casa/)
          .first(),
      ).toBeVisible();
      await expect(page.getByText(pet.name)).toHaveCount(0);
    },
  );

  test("la administración envía un recordatorio general y no lo puede repetir en la semana", async ({
    page,
  }, testInfo) => {
    const species = testInfo.project.name === "mobile" ? "cat" : "dog";
    await actAs(page, { role: "admin" });
    await page.goto("/mascotas");
    for (const message of [/Recordatorio enviado a \d+ casas?/, /Ya enviaste este recordatorio/]) {
      await page.getByRole("heading", { name: "Recordatorio general por fecas" }).click();
      await page.getByLabel("¿A quiénes?").selectOption(species);
      await page.getByRole("button", { name: "Enviar recordatorio" }).click();
      await page.getByRole("button", { name: "Sí, enviar" }).click();
      await expect(notification(page, message)).toBeVisible();
    }
  });

  test(
    "la mascota que registra la administración no sale del censo sin su autorización",
    { tag: CRITICAL },
    async ({ page }, testInfo) => {
      const mobile = testInfo.project.name === "mobile";
      const unit = demo.units[mobile ? 40 : 41];
      const name = `Gata ${testInfo.project.name}${testInfo.retry || ""}`;
      const menu = (option: string) => async () => {
        await page.getByRole("button", { name: `Opciones de ${name}` }).click();
        await page.getByRole("button", { name: option, exact: true }).click();
      };

      // * La administración la registra en una casa ajena.
      await actAs(page, { role: "admin" });
      await page.goto("/mascotas");
      await page.getByRole("heading", { name: "Agregar mascota" }).click();
      await page.getByRole("combobox", { name: "Vivienda" }).selectOption({ label: unit.label });
      await page.getByRole("textbox", { name: "Nombre" }).fill(name);
      await page.getByRole("combobox", { name: "Tipo" }).selectOption("cat");
      await page.getByLabel(/^Agregar fotos?$/).setInputFiles(photo);
      await expect(page.getByRole("button", { name: "Quitar la foto 1" })).toBeVisible();
      await page.getByRole("button", { name: "Registrar mascota" }).click();
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      const url = page.url();

      // * La casa no puede darla de baja: la pide.
      await actAs(page, { unitId: unit.id });
      await page.goto(url);
      await page.getByRole("button", { name: `Opciones de ${name}` }).click();
      await expect(page.getByRole("button", { name: "Dar de baja", exact: true })).toHaveCount(0);
      await page.getByRole("button", { name: "Pedir la baja", exact: true }).click();
      await page.getByLabel("¿Por qué?").selectOption("not-ours");
      await page.getByRole("button", { name: "Pedir la baja", exact: true }).last().click();
      await expect(notification(page, "Solicitud enviada a la administración")).toBeVisible();
      await expect(page.getByText("La administración la está revisando").filter({ visible: true })).toBeVisible();

      // * La administración no la autoriza y dice por qué.
      await actAs(page, { role: "admin" });
      await page.goto("/mascotas");
      const requests = page.getByRole("region", { name: /Solicitudes de baja/ });
      await expect(requests.getByRole("listitem").filter({ hasText: name })).toContainText("No es nuestra");
      await requests.getByRole("link", { name: new RegExp(name) }).click();
      await page.getByRole("button", { name: "No autorizar" }).click();
      await page.getByLabel("¿Por qué no se autoriza?").fill("La vimos entrar a la casa");
      await page.getByRole("button", { name: "Enviar respuesta" }).click();
      await expect(notification(page, "Respuesta enviada a la casa")).toBeVisible();

      // * La casa lee el motivo y la vuelve a pedir; esta vez se autoriza.
      await actAs(page, { unitId: unit.id });
      await page.goto(url);
      await expect(page.getByText("La vimos entrar a la casa").filter({ visible: true })).toBeVisible();
      await menu("Pedir la baja")();
      await page.getByLabel("¿Por qué?").selectOption("rehomed");
      await page.getByRole("button", { name: "Pedir la baja", exact: true }).last().click();
      await expect(page.getByText("La administración la está revisando").filter({ visible: true })).toBeVisible();
      await actAs(page, { role: "admin" });
      await page.goto(url);
      await page.getByRole("button", { name: "Autorizar la baja" }).click();
      await page.getByRole("button", { name: "Sí, autorizar" }).click();
      await expect(notification(page, "Baja autorizada: salió del censo")).toBeVisible();
      await expect(page.getByText(`${name} fue dada de baja`).filter({ visible: true })).toBeVisible();
    },
  );
});
