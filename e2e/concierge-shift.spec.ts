import { expect, test } from "@playwright/test";
import { CRITICAL } from "./env";
import { openReplacementForm, readConciergeNotice, skipFingerprintOffer, turnOnConciergeShift } from "./concierge";
import { actAs } from "./session";
import { config, demo, notification } from "./site";

/**
 * * Conserje de turno: la caseta se identifica con nombre y PIN, un reemplazo se registra y la gestión lo
 * * aprueba. Cada proyecto usa su propio conserje y su propio reemplazo (corren en paralelo contra el mismo
 * * almacenamiento).
 * ! El interruptor solo se enciende (nunca se apaga aquí): apagarlo rompería al otro proyecto.
 */
const PIN = "1234";
const turnOn = turnOnConciergeShift;

test.beforeEach(() => {
  test.skip(!config.features.conciergeShift, "El condominio no tiene el conserje de turno contratado.");
});

test("el conserje se identifica con su PIN y luego cambia de conserje", async ({ page }, testInfo) => {
  const concierge = demo.concierges?.[testInfo.project.name === "mobile" ? 0 : 1];
  test.skip(!concierge, "Faltan conserjes en los datos demo.");
  const name = `${concierge!.firstName} ${concierge!.lastName}`;
  await turnOn(page);

  // * Sin nadie de turno, la app abre en el turno; puede seguir sin identificarse y el aviso lo recuerda.
  await actAs(page, { role: "concierge" });
  await page.goto("/");
  await expect(page).toHaveURL(/\/turno$/);
  // * Pantalla enfocada: sin menú, y la única salida es seguir sin identificarse.
  await expect(page.getByRole("navigation", { name: "Principal" })).toHaveCount(0);
  await expect(page.getByRole("banner").getByRole("link", { name: /Identificarme/ })).toHaveCount(0);
  // * Ni el botón de la cuenta: diría "Sin identificar" justo mientras se identifica.
  await expect(page.getByRole("banner").getByLabel(/^Nadie se identificó en la caseta\./)).toHaveCount(0);
  await page.getByRole("button", { name: "Seguir sin identificarme" }).click();
  await expect(page.getByRole("navigation", { name: "Principal" }).first()).toBeVisible();
  await expect(page.getByText("Nadie se identificó en la caseta.")).toBeVisible();
  await expect(page.getByRole("banner").getByLabel(/^Nadie se identificó en la caseta\./)).toBeVisible();

  // * Cambia el turno con la app abierta: el inicio lo lleva de nuevo al turno y puede volver a seguir sin identificarse.
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Visitas" }).click();
  await expect(page).toHaveURL(/\/visitas$/);
  await page.context().clearCookies({ name: "concierge_shift_skip" });
  await page.getByRole("banner").getByRole("link").first().click();
  await expect(page).toHaveURL(/\/turno$/);
  await page.getByRole("button", { name: "Seguir sin identificarme" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Conserjería" })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole("main").getByRole("link", { name: "Identificarme" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Turno de conserjería" })).toBeVisible();

  await page.getByRole("radio", { name }).check();
  await page.getByLabel("PIN", { exact: true }).fill(PIN);
  await page.getByRole("button", { name: "Empezar turno", exact: true }).click();
  await expect(notification(page, "Turno iniciado")).toBeVisible();
  await skipFingerprintOffer(page);
  // * El botón de la cuenta dice quién está de turno y ahí mismo se termina.
  const account = page.getByRole("banner").getByLabel(new RegExp(`^De turno: ${name}\\.`));
  await expect(account).toBeVisible();
  await expect(page.getByText("Nadie se identificó en la caseta.")).toHaveCount(0);

  // * Con el turno abierto, la pantalla del turno no tiene nada que ofrecer: lleva al inicio.
  await page.goto("/turno");
  await expect(page).not.toHaveURL(/\/turno$/);
  await account.click();
  await page.getByRole("button", { name: "Terminar mi turno" }).click();
  await expect(notification(page, "Turno terminado")).toBeVisible();
  await expect(page).toHaveURL(/\/turno$/);
  await expect(page.getByRole("group", { name: "¿Quién eres?" })).toBeVisible();
});

/**
 * * Crítico: contra Supabase recorre el turno completo (cookie → cabecera x-concierge-shift → la base), que el
 * * modo demo no ve. No necesita conserjes en el seed: el reemplazo se crea en la prueba.
 */
test(
  "un reemplazo se registra en la caseta y la administración lo aprueba",
  { tag: CRITICAL },
  async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === "mobile";
    const lastName = mobile ? "Movil" : "Escritorio";
    const rut = mobile ? "17.000.003-K" : "18.000.004-6";
    await turnOn(page);

    await actAs(page, { role: "concierge" });
    await page.goto("/turno");
    const form = await openReplacementForm(page);
    await form.getByLabel("RUT").fill(rut);
    await form.getByLabel("Nombre").fill("reemplazo");
    await form.getByLabel("Apellido").fill(lastName);
    await form.getByLabel("Tu PIN", { exact: true }).fill(PIN);
    await form.getByLabel("Repite el PIN", { exact: true }).fill(PIN);
    await form.getByRole("button", { name: "Registrarme y empezar turno" }).click();
    await expect(notification(page, "Turno iniciado")).toBeVisible();
    // * El nombre queda con mayúscula inicial. En su primer turno lee el aviso de privacidad, y no hay cómo saltárselo.
    const name = `Reemplazo ${lastName}`;
    await expect(page).toHaveURL(/\/ingresar\/privacidad$/);
    await page.goto("/");
    await readConciergeNotice(page, name);
    await skipFingerprintOffer(page);
    const account = page.getByRole("banner").getByLabel(new RegExp(`^De turno: ${name}\\.`));
    await expect(account).toBeVisible();

    // * Lo lee una sola vez: en el turno siguiente entra directo.
    await account.click();
    await page.getByRole("button", { name: "Terminar mi turno" }).click();
    await expect(page).toHaveURL(/\/turno$/);
    await page.getByRole("radio", { name: new RegExp(name) }).check();
    await page.getByLabel("PIN", { exact: true }).fill(PIN);
    await page.getByRole("button", { name: "Empezar turno", exact: true }).click();
    await skipFingerprintOffer(page);
    await expect(account).toBeVisible();

    await actAs(page, { role: "admin" });
    await page.goto("/administracion/conserjes");
    const card = page.getByRole("article", { name });
    await expect(card).toContainText("Pendiente");
    await card.getByRole("button", { name: `Aprobar a ${name}` }).click();
    await expect(notification(page, `${name} aprobado.`)).toBeVisible();
    await expect(card).toContainText("Aprobado");
  },
);

/** El vecino sabe quién lo atiende: la administración carga la foto, el conserje se identifica y aparece en el inicio. */
test("los vecinos ven en el inicio quién está en la caseta, solo con su primer nombre y su foto", async ({
  page,
}, testInfo) => {
  test.skip(!config.features.conciergeOnDuty, "El condominio no muestra quién está de turno.");
  const mobile = testInfo.project.name === "mobile";
  const [first, rut] = mobile ? ["Mauricio", "23.000.011-5"] : ["Esteban", "23.000.012-3"];
  const name = `${first} Andrés Visible`;
  await turnOn(page);
  const visible = page.getByRole("switch", { name: "Mostrar a los vecinos quién está de turno" });
  if (!(await visible.isVisible())) await page.getByLabel(/^Secciones de Conserje de turno/).click();
  if ((await visible.getAttribute("aria-checked")) === "false") await visible.click();
  await expect(visible).toHaveAttribute("aria-checked", "true");

  await page.goto("/administracion/conserjes");
  await page.getByText("Agregar conserje", { exact: true }).first().click();
  await page.locator("#new-concierge-rut").fill(rut);
  await page.locator("#new-concierge-firstName").fill(`${first} Andrés`);
  await page.locator("#new-concierge-lastName").fill("Visible");
  await page.locator("#new-concierge-kind").selectOption("replacement");
  await page
    .locator("form", { has: page.locator("#new-concierge-rut") })
    .getByRole("button", { name: "Agregar conserje" })
    .click();
  const card = page.getByRole("article", { name });
  await expect(card).toContainText("Reemplazo");
  await card.getByRole("button", { name: `Opciones de ${name}` }).click();
  await page.getByRole("button", { name: "Agregar foto" }).click();
  const picker = page.getByLabel("Elegir foto");
  await expect(picker).not.toHaveAttribute("multiple");
  await picker.focus();
  await picker.setInputFiles("public/logos/santa-herminia-mark.png");
  // * El botón de elegir desaparece con la foto: el foco no se pierde.
  await expect(page.getByRole("button", { name: "Quitar la foto 1" })).toBeFocused();
  await page.getByRole("button", { name: "Guardar foto" }).click();
  await expect(notification(page, `Foto de ${name} guardada`)).toBeVisible();
  await expect(card.locator("img")).toBeVisible();

  // * Su aviso pide los días y el turno, y se abre escrito, con su ficha y su foto.
  await card.getByRole("button", { name: `Opciones de ${name}` }).click();
  await page.getByRole("button", { name: "Avisar a la comunidad" }).click();
  await card.getByLabel("Turno", { exact: true }).selectOption({ index: 2 });
  await card.getByRole("button", { name: "Preparar el aviso" }).click();
  await expect(page).toHaveURL(/conserje=.+desde=.+turno=/);
  await expect(page.getByRole("textbox", { name: "Título" })).toHaveValue(/^Reemplazo en la conserjería: .+ de .+/);
  await expect(page.getByText(`Ficha ${name}.pdf`)).toBeVisible();
  await expect(page.getByRole("button", { name: "Quitar la foto 1" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Publicar aviso" })).toBeEnabled();

  await actAs(page, { role: "concierge" });
  await page.goto("/turno");
  await page.getByRole("radio", { name }).check();
  await page.getByLabel("PIN", { exact: true }).fill(PIN);
  await page.getByRole("button", { name: "Empezar turno", exact: true }).click();
  await readConciergeNotice(page, name);

  await actAs(page, { role: "resident" });
  for (const path of ["/", "/comunidad"]) {
    await page.goto(path);
    const item = page.getByRole("region", { name: "En la caseta" }).getByRole("listitem").filter({ hasText: first });
    await expect(item).toContainText("de reemplazo");
    await expect(item).toContainText(/De turno hasta las \d{2}:\d{2}/);
    await expect(item).not.toContainText("Visible");
    // * La foto llega de verdad (no un 404 con su recuadro).
    await expect
      .poll(() => item.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
  }
});

test("un vecino no entra al turno ni a la gestión de conserjes", async ({ page }) => {
  await actAs(page, { role: "resident" });
  await page.goto("/turno");
  await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
  await page.goto("/administracion/conserjes");
  await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
});

/** Con los turnos de ejemplo del mes pasado, que no cambian mientras corren los demás tests. */
test("la administración ve cómo se repartieron los turnos, los de cada conserje y su ficha", async ({ page }) => {
  const concierge = demo.concierges?.[0];
  test.skip(!concierge, "Faltan conserjes en los datos demo.");
  const name = `${concierge!.firstName} ${concierge!.lastName}`;
  await actAs(page, { role: "admin" });
  await page.goto("/administracion/conserjes");
  await page.getByRole("link", { name: "Ver turnos" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Turnos de la caseta" })).toBeVisible();
  await page.getByRole("link", { name: "Mes anterior" }).click();
  await expect(page).toHaveURL(/mes=\d{4}-\d{2}/);
  const table = page.getByRole("table");
  await expect(table.getByRole("row")).toHaveCount(1 + demo.concierges!.length);
  await expect(page.getByText("Sin identificar").first()).toBeVisible();

  await table.getByRole("link", { name }).click();
  await expect(page).toHaveURL(/conserje=/);
  await expect(page.getByLabel("Conserje", { exact: true })).toHaveValue(/.+/);
  await expect(table.getByRole("row")).toHaveCount(2);
  await expect(page.getByText("Sin identificar")).toHaveCount(0);

  // * Su menú: las dos fichas son PDF y el aviso se abre escrito, con la ficha adjunta.
  await page.goto("/administracion/conserjes");
  const card = page.getByRole("article", { name });
  await card.getByRole("button", { name: `Opciones de ${name}` }).click();
  for (const label of ["Ficha para vecinos (PDF)", "Ficha completa (PDF)"]) {
    const href = await card.getByRole("link", { name: label }).getAttribute("href");
    const response = await page.request.get(href!);
    expect(response.headers()["content-type"]).toBe("application/pdf");
  }
  await card.getByRole("link", { name: "Avisar a la comunidad" }).click();
  await expect(page.getByRole("textbox", { name: "Título" })).toHaveValue("Quién atiende la conserjería");
  await expect(page.getByText(`Ficha ${name}.pdf`)).toBeVisible();
  await expect(page.getByText(/no tiene foto/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Publicar aviso" })).toBeEnabled();
});

test("los turnos y las fichas no se abren sin permiso", async ({ page }) => {
  for (const role of ["resident", "concierge"] as const) {
    await actAs(page, { role });
    await page.goto("/administracion/conserjes/turnos");
    await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
    for (const path of ["/conserjes/ficha/conserje-1", "/conserjes/ficha/conserje-1?completa=1"])
      expect((await page.request.get(path)).status()).toBe(404);
  }
});
