import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { backend, CRITICAL } from "./env";
import { expectReadableQr } from "./qr";
import { actAs, mailpit, readCode } from "./session";
import { config, demo, notification } from "./site";

/**
 * * Ingreso seguro: passkey (entrar sin el código del correo) y app de códigos (segundo factor). Con
 * * Supabase, contra la base real: el modo demo no tiene cuentas. Cada test usa su propia vivienda (las
 * * demás specs no la usan) y sale borrando las cookies, sin cerrar la sesión: cerrarla revocaría la de
 * * los otros workers que comparten la cuenta.
 */

/** Código TOTP (RFC 6238, SHA-1, 30 s, 6 dígitos) como el de Google Authenticator. */
function totp(secret: string, at = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret.replace(/=+$/, "")].map((c) => alphabet.indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const hmac = crypto.createHmac("sha1", key).update(counter).digest();
  const offset = hmac[19] & 15;
  return ((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, "0");
}

/** Un código que aún no se usó: Supabase no acepta dos veces el mismo en la misma ventana de 30 s. */
async function freshCode(secret: string, used: string): Promise<string> {
  let code = totp(secret);
  while (code === used) {
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    code = totp(secret);
  }
  return code;
}

/** El super administrador enciende una opción de "Ingreso" en Administración (si estaba apagada). */
async function enableLoginOption(page: Page, label: string) {
  await actAs(page, { role: "superadmin" });
  await page.goto("/administracion");
  const toggle = page.getByRole("region", { name: "Ingreso" }).getByRole("switch", { name: label });
  if ((await toggle.getAttribute("aria-checked")) !== "true") {
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
  }
}

/** Autenticador virtual de Chromium: hace de huella o Face ID. Devuelve cuántas passkeys guarda. */
async function addVirtualAuthenticator(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return async () => (await cdp.send("WebAuthn.getCredentials", { authenticatorId })).credentials.length;
}

/** Ingresa con el correo y el código de Mailpit, sin esperar llegar a la app (puede faltar el de la app). */
async function enterEmailCode(page: Page, email: string) {
  await mailpit("DELETE", email);
  await page.goto("/ingresar");
  await page.getByLabel("Correo").fill(email);
  await page.getByRole("button", { name: "Enviar código de acceso" }).click();
  let code = "";
  await expect.poll(async () => (code = await readCode(email))).toMatch(/^\d{6}$/);
  await page.getByLabel("Código de 6 dígitos").fill(code);
  await page.getByRole("button", { name: "Ingresar" }).click();
}

/**
 * Cambia el perfil de una persona directo en la base local: la app no deja pasar a un vecino a conserjería. Sin
 * triggers (`session_replication_role`), que lo rechazarían. El contenedor lleva el `project_id` de supabase/config.jsonc.
 */
function setRole(email: string, role: "resident" | "concierge") {
  const sql = `begin; set local session_replication_role = replica; update public.people set role = '${role}' where email = '${email}' returning role; commit;`;
  const args = ["exec", "supabase_db_comunitara", "psql", "-U", "postgres", "-At", "-v", "ON_ERROR_STOP=1", "-c", sql];
  expect(execFileSync("docker", args, { encoding: "utf8" })).toContain(role);
}

test.describe("ingreso seguro", () => {
  test.skip(backend !== "supabase", "Passkeys y app de códigos necesitan las cuentas de Supabase.");
  test.skip(!config.features.loginPasskey || !config.features.loginTotp, "El condominio no tiene ingreso seguro.");

  test(
    "el vecino registra una passkey y entra con ella, sin el código del correo",
    { tag: CRITICAL },
    async ({ page }) => {
      const unit = demo.units[41];
      await enableLoginOption(page, "Ingreso con huella o Face ID");

      await addVirtualAuthenticator(page);

      await actAs(page, { unitId: unit.id });
      await page.goto("/perfil");
      await page.getByRole("button", { name: "Agregar passkey" }).click();
      await expect(notification(page, "Passkey agregada")).toBeVisible();
      await expect(page.getByRole("list", { name: "Tus passkeys" })).toContainText("Passkey 1");

      await page.context().clearCookies();
      await page.goto("/ingresar");
      await page.getByRole("button", { name: "Entrar con huella o Face ID" }).click();
      await expect(page).not.toHaveURL(/\/ingresar/);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    },
  );

  test("la cuenta de la caseta no entra con passkey", { tag: CRITICAL }, async ({ page }) => {
    const unit = demo.units[46];
    const person = demo.residents.find((resident) => resident.unitId === unit.id && resident.role === "resident");
    if (!person?.email) throw new Error(`demo.ts no tiene un vecino con correo en ${unit.label}.`);
    await enableLoginOption(page, "Ingreso con huella o Face ID");
    await addVirtualAuthenticator(page);

    // * La registra como vecino y después pasa a conserjería: la passkey sigue en su cuenta.
    await actAs(page, { unitId: unit.id });
    await page.goto("/perfil");
    await page.getByRole("button", { name: "Agregar passkey" }).click();
    await expect(notification(page, "Passkey agregada")).toBeVisible();
    await page.context().clearCookies();
    setRole(person.email, "concierge");
    try {
      await page.goto("/ingresar");
      await page.getByRole("button", { name: "Entrar con huella o Face ID" }).click();
      await expect(
        page.getByText("La cuenta de conserjería entra con el código del correo, no con passkey."),
      ).toBeVisible();

      // * La passkey era válida: la sesión que alcanzó a abrir queda cerrada.
      const cookies = await page.context().cookies();
      expect(cookies.filter(({ name, value }) => /^sb-.+-auth-token/.test(name) && value)).toEqual([]);
      await page.goto("/perfil");
      await expect(page).toHaveURL(/\/ingresar$/);
    } finally {
      setRole(person.email, "resident");
    }
  });

  test(
    "con la app de códigos, después del correo pide su código; la administración la restablece",
    { tag: CRITICAL },
    async ({ page }) => {
      // * Puede esperar hasta 30 s un código nuevo de la app (no se acepta dos veces el mismo).
      test.setTimeout(60_000);
      const unit = demo.units[42];
      const person = demo.residents.find((resident) => resident.unitId === unit.id && resident.role === "resident");
      if (!person?.email) throw new Error(`demo.ts no tiene un vecino con correo en ${unit.label}.`);
      await enableLoginOption(page, "App de códigos");

      // * La activa en Mi Perfil: la clave del QR y el primer código.
      await actAs(page, { unitId: unit.id });
      await page.goto("/perfil");
      await page.getByRole("button", { name: "Activar app de códigos" }).click();
      const secret = (await page.locator("[data-totp-secret]").getAttribute("data-totp-secret")) ?? "";
      await expectReadableQr(page.getByRole("img", { name: "Código QR para la app de códigos" }));
      const first = totp(secret);
      await page.getByLabel("Código de la app").fill(first);
      await page.getByRole("button", { name: "Activar", exact: true }).click();
      await expect(notification(page, "App de códigos activada")).toBeVisible();

      // * Con solo el código del correo no entra: le falta el de la app.
      await page.context().clearCookies();
      await enterEmailCode(page, person.email);
      await expect(page).toHaveURL(/\/ingresar\/codigo-app$/);
      await page.goto("/");
      await expect(page).toHaveURL(/\/ingresar\/codigo-app$/);
      await page.getByLabel("Código de 6 dígitos").fill(await freshCode(secret, first));
      await page.getByRole("button", { name: "Ingresar" }).click();
      await expect(page).not.toHaveURL(/\/ingresar/);

      // * Perdió el celular: la administración restablece su ingreso y vuelve a entrar solo con el correo.
      await page.context().clearCookies();
      await actAs(page, { role: "admin" });
      // * Por el listado: en Supabase la vivienda tiene un uuid, no el id de demo.ts.
      await page.goto("/administracion/vecinos");
      await page.getByLabel("Buscar por casa, nombre, correo o patente").fill(person.name);
      await page.getByRole("link", { name: `Editar ${unit.label}` }).click();
      await expect(page.getByRole("heading", { level: 1, name: unit.label })).toBeVisible();
      const card = page.getByRole("article", { name: person.name });
      await card.getByRole("button", { name: `Opciones de ${person.name}` }).click();
      await page.getByRole("button", { name: "Restablecer ingreso seguro" }).click();
      await page.getByRole("button", { name: "Sí, restablecer" }).click();
      await expect(notification(page, `Ingreso de ${person.name} restablecido`)).toBeVisible();

      await page.context().clearCookies();
      await enterEmailCode(page, person.email);
      await expect(page).not.toHaveURL(/\/ingresar/);
    },
  );
});

test.describe("ingreso seguro: passkey y app de códigos juntas", () => {
  test.skip(backend !== "supabase", "Passkeys y app de códigos necesitan las cuentas de Supabase.");
  test.skip(!config.features.loginPasskey || !config.features.loginTotp, "El condominio no tiene ingreso seguro.");

  test(
    "con ambas activas, entra con la passkey y la quita con el código de la app",
    { tag: CRITICAL },
    async ({ page }) => {
      test.setTimeout(60_000);
      const unit = demo.units[43];
      await enableLoginOption(page, "Ingreso con huella o Face ID");
      await enableLoginOption(page, "App de códigos");
      const storedPasskeys = await addVirtualAuthenticator(page);

      await actAs(page, { unitId: unit.id });
      await page.goto("/perfil");
      await page.getByRole("button", { name: "Agregar passkey" }).click();
      await expect(notification(page, "Passkey agregada")).toBeVisible();
      await page.getByRole("button", { name: "Activar app de códigos" }).click();
      const secret = (await page.locator("[data-totp-secret]").getAttribute("data-totp-secret")) ?? "";
      const first = totp(secret);
      await page.getByLabel("Código de la app").fill(first);
      await page.getByRole("button", { name: "Activar", exact: true }).click();
      await expect(notification(page, "App de códigos activada")).toBeVisible();

      // * Entra con la huella: la passkey basta sola, sin el código de la app.
      await page.context().clearCookies();
      await page.goto("/ingresar");
      await page.getByRole("button", { name: "Entrar con huella o Face ID" }).click();
      await expect(page).not.toHaveURL(/\/ingresar/);

      // * Para quitarla pide antes el código de la app (Supabase lo exige con la app activa).
      await page.goto("/perfil");
      const passkeys = page.getByRole("region", { name: "Entrar con huella o Face ID" });
      await expect(passkeys.getByRole("button", { name: "Quitar passkey 1" })).toHaveCount(0);
      await passkeys.getByLabel("Código de la app").fill(await freshCode(secret, first));
      await passkeys.getByRole("button", { name: "Confirmar" }).click();
      await expect(notification(page, "Código confirmado")).toBeVisible();
      expect(await storedPasskeys()).toBe(1);
      await passkeys.getByRole("button", { name: "Quitar passkey 1" }).click();
      await expect(passkeys.getByText("¿Quitar la passkey 1?")).toBeVisible();
      await passkeys.getByRole("button", { name: "Quitar", exact: true }).click();
      await expect(notification(page, "Passkey quitada")).toBeVisible();
      await expect(page.getByText("Aún no tienes passkeys")).toBeVisible();
      // * El celular también la borra: si no, la seguiría ofreciendo al entrar.
      await expect.poll(storedPasskeys).toBe(0);
    },
  );
});

test.describe("ingreso seguro en Administración", () => {
  test.skip(!config.features.loginPasskey, "El condominio no tiene ingreso seguro.");

  test("solo el super administrador ve las opciones de ingreso", async ({ page }) => {
    await actAs(page, { role: "admin" });
    await page.goto("/administracion");
    await expect(page.getByRole("heading", { name: "Vecinos" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Ingreso" })).toHaveCount(0);

    await actAs(page, { role: "superadmin" });
    await page.goto("/administracion");
    await expect(
      page.getByRole("region", { name: "Ingreso" }).getByRole("switch", { name: "App de códigos" }),
    ).toBeVisible();
  });

  test("apagar la app de códigos pide confirmar con cuántos la usan", async ({ page }, testInfo) => {
    // * Con Supabase, los otros tests la necesitan encendida; en demo, ambos proyectos comparten la memoria.
    test.skip(backend !== "demo" || testInfo.project.name !== "desktop", "Solo en demo y en un proyecto.");
    await enableLoginOption(page, "App de códigos");
    const region = page.getByRole("region", { name: "Ingreso" });
    const toggle = region.getByRole("switch", { name: "App de códigos" });

    await toggle.click();
    await expect(region.getByText("Nadie usa la app de códigos todavía. ¿Apagarla?")).toBeFocused();
    await region.getByRole("button", { name: "Cancelar" }).click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");

    await toggle.click();
    await region.getByRole("button", { name: "Apagar" }).click();
    await expect(notification(page, "App de códigos: apagado")).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
  });
});
