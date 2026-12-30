import { expect, test } from "@playwright/test";
import { CRITICAL } from "./env";
import { readConciergeNotice, skipFingerprintOffer, turnOnConciergeShift } from "./concierge";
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
    await page.getByRole("button", { name: "No estoy en la lista" }).click();
    const form = page.getByRole("region", { name: "Regístrate como reemplazo" });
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

test("un vecino no entra al turno ni a la gestión de conserjes", async ({ page }) => {
  await actAs(page, { role: "resident" });
  await page.goto("/turno");
  await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
  await page.goto("/administracion/conserjes");
  await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
});
