import { expect, test } from "@playwright/test";
import { expectReadableQr } from "./qr";
import { actAs } from "./session";
import { config, notification } from "./site";

/** * Aviso de privacidad (Ley 21.719): público, con el cartel de la caseta y el responsable que edita la administración. */
test("el aviso de privacidad se lee sin sesión, con los plazos del condominio", async ({ page }) => {
  await page.goto("/privacidad");
  await expect(page.getByRole("heading", { level: 1, name: "Aviso de privacidad" })).toBeVisible();
  await expect(page.getByRole("contentinfo")).toHaveText(/^© \d{4} Comunitara$/);
  await expect(page.getByRole("heading", { name: "Tu cuenta y tu vivienda" })).toBeVisible();
  if (config.modules.visitors) {
    await expect(page.getByRole("heading", { name: "Visitas", exact: true })).toBeVisible();
    await expect(page.getByText(/^Registro de ingresos: \d+ meses\.$/)).toBeVisible();
  }
  await expect(page.getByRole("heading", { name: "Tus derechos" })).toBeVisible();
  await expect(page.getByText(/No los usamos para publicidad/)).toBeVisible();
});

test("el ingreso abre el aviso de privacidad en otra pestaña", async ({ page }) => {
  await page.goto("/ingresar");
  const [notice] = await Promise.all([
    page.waitForEvent("popup"),
    page.getByRole("link", { name: /aviso de privacidad/i }).click(),
  ]);
  await expect(notice).toHaveURL(/\/privacidad$/);
  await expect(page).toHaveURL(/\/ingresar$/);
});

test("el cartel de la caseta lleva un QR al aviso", async ({ page }) => {
  await page.goto("/privacidad/cartel");
  await expect(page.getByRole("heading", { name: "Tus datos en la caseta" })).toBeVisible();
  const qr = page.getByRole("img", { name: "QR del aviso de privacidad" });
  await expect(qr).toHaveAttribute("data-code", `${config.url}/privacidad`);
  await expectReadableQr(qr);
  await expect(page.getByRole("button", { name: "Imprimir cartel" })).toBeVisible();
});

/** * El responsable es uno solo: solo el proyecto de celular lo cambia (el de escritorio comparte el almacenamiento). */
test("la administración completa el correo para ejercer los derechos", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Un solo proyecto cambia el responsable.");
  await actAs(page, { role: "admin" });
  await page.goto("/administracion");
  await page.getByRole("link", { name: /Aviso de privacidad/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Aviso de privacidad" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Lo leyeron \d+ de \d+ personas/ })).toBeVisible();

  await page.getByLabel("Correo para ejercer los derechos").fill("derechos@condominio.invalid");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(notification(page, "Responsable de los datos guardado")).toBeVisible();

  await page.goto("/privacidad");
  await expect(page.getByRole("link", { name: "derechos@condominio.invalid" })).toBeVisible();
});

test("el comité no ve la gestión del aviso", async ({ page }) => {
  await actAs(page, { role: "committee" });
  await page.goto("/administracion/privacidad");
  await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
});
