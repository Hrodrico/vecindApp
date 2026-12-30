import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { readConciergeNotice, turnOnConciergeShift } from "./concierge";
import { CRITICAL } from "./env";
import { actAs } from "./session";
import { config, notification } from "./site";

/**
 * * Huella de cada conserje: la caseta muestra un QR, el "celular" del conserje (otra pestaña con un autenticador
 * * virtual de Chromium, que firma como lo haría la huella) abre el enlace y la caseta sigue sola. Se registra un
 * * reemplazo propio por proyecto (corren en paralelo contra el mismo almacenamiento).
 */
const PIN = "1234";

/** El celular del conserje: una pestaña con un autenticador de plataforma que verifica al usuario (la huella). */
async function phoneWithFingerprint(context: BrowserContext): Promise<Page> {
  const phone = await context.newPage();
  const cdp = await context.newCDPSession(phone);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return phone;
}

/** El enlace que lleva el QR de la caseta. */
async function qrLink(booth: Page, name: RegExp): Promise<string> {
  const qr = booth.getByRole("img", { name });
  await expect(qr).toBeVisible();
  const url = await qr.getAttribute("data-code");
  expect(url).toMatch(/\/huella\/[0-9a-f-]{36}$/);
  return url!;
}

test.beforeEach(() => {
  test.skip(!config.features.conciergeFingerprint, "El condominio no tiene la huella de los conserjes contratada.");
});

// * Crítico: contra Supabase completa la huella con la clave secreta (funciones de service_role), que el demo no ve.
test(
  "el conserje registra su huella en su celular y después se identifica con ella",
  { tag: CRITICAL },
  async ({ page, context }, testInfo) => {
    const mobile = testInfo.project.name === "mobile";
    const lastName = mobile ? "Huella Movil" : "Huella Escritorio";
    const rut = mobile ? "19.000.005-2" : "20.000.006-4";
    const name = `Reemplazo ${lastName}`;
    await turnOnConciergeShift(page);

    // * Un reemplazo nuevo entra con su PIN, lee el aviso de privacidad y la app le ofrece registrar su huella.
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
    await readConciergeNotice(page, name);
    await expect(page.getByRole("heading", { level: 1, name: "Registra tu huella" })).toBeVisible();

    // * Registrar: el QR lo escanea el celular, que pide la huella; la caseta sigue sola.
    await page.getByRole("button", { name: "Mostrar QR" }).click();
    const phone = await phoneWithFingerprint(context);
    await phone.goto(await qrLink(page, new RegExp(`^QR para registrar tu huella: ${name}$`)));
    await phone.getByRole("button", { name: "Registrar mi huella" }).click();
    await expect(phone.getByText("Huella registrada")).toBeVisible();
    await expect(notification(page, "Huella registrada")).toBeVisible();
    // * El QR sirve una sola vez.
    await phone.reload();
    await expect(phone.getByText("Este QR venció o ya se usó.")).toBeVisible();

    // * Termina su turno y vuelve con la huella, sin escribir el PIN.
    const account = page.getByRole("banner").getByLabel(new RegExp(`^De turno: ${name}\\.`));
    await account.click();
    await expect(page.getByRole("link", { name: "Registrar mi huella" })).toHaveCount(0);
    await page.getByRole("button", { name: "Terminar mi turno" }).click();
    await expect(page).toHaveURL(/\/turno$/);
    await page.getByRole("radio", { name: new RegExp(name) }).check();
    await expect(page.getByLabel("PIN", { exact: true })).toHaveCount(0);
    await phone.goto(await qrLink(page, new RegExp(`^QR para identificarte: ${name}$`)));
    await phone.getByRole("button", { name: "Poner mi huella" }).click();
    await expect(phone.getByText("Tu turno quedó iniciado en la caseta.")).toBeVisible();
    await expect(notification(page, "Turno iniciado")).toBeVisible();
    await expect(account).toBeVisible();

    // * Perdió el celular: la administración quita su huella y vuelve al PIN.
    await actAs(page, { role: "admin" });
    await page.goto("/administracion/conserjes");
    const card = page.getByRole("article", { name });
    await expect(card).toContainText("Con huella");
    await card.getByRole("button", { name: `Opciones de ${name}` }).click();
    await page.getByRole("button", { name: "Quitar huella" }).click();
    await page.getByRole("button", { name: "Sí, quitar huella" }).click();
    await expect(notification(page, `Huella de ${name} quitada.`)).toBeVisible();
    await expect(card).toContainText("Sin huella");
  },
);

test("el enlace de un QR inventado no muestra nada", async ({ page }) => {
  await page.goto("/huella/00000000-0000-4000-8000-000000000000");
  await expect(page.getByText("Este QR venció o ya se usó.")).toBeVisible();
  await page.goto("/huella/no-es-un-id");
  await expect(page.getByText("Este QR venció o ya se usó.")).toBeVisible();
});
