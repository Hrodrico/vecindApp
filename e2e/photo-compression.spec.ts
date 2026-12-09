import { join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import { actAs } from "./session";
import { config } from "./site";

/**
 * * Compresión de fotos en el navegador (lib/image-compress.ts), en el diagnóstico del modo demo. Corre también en
 * * WebKit (motor de Safari), que no genera WebP con el canvas: ahí la foto debe salir igual en WebP (WebAssembly).
 * * Las imágenes se generan al correr: una foto del tamaño de una cámara con ruido (el peor caso para comprimir) y
 * * una captura de pantalla PNG con texto (la cédula ficticia).
 */
const CEDULA = join(process.cwd(), "e2e", "fixtures", "cedula-ficticia.jpg");
const rules = config.wall;

async function cameraPhoto() {
  const card = await sharp(CEDULA).resize(2400).toBuffer();
  return sharp({
    create: {
      width: 4032,
      height: 3024,
      channels: 3,
      background: "#6b8e5a",
      noise: { type: "gaussian", mean: 120, sigma: 40 },
    },
  })
    .composite([{ input: card, top: 600, left: 800 }])
    .jpeg({ quality: 92 })
    .toBuffer();
}

const screenshot = () => sharp(CEDULA).resize(1170).png().toBuffer();

async function compress(page: Page, name: string, buffer: Buffer, mimeType: string): Promise<Locator> {
  const results = page.getByRole("list", { name: "Resultados" });
  const before = await results.getByRole("listitem").count();
  await page.getByLabel("Fotos para probar").setInputFiles({ name, mimeType, buffer });
  const row = results.getByRole("listitem").nth(before);
  await expect(row).toContainText(name, { timeout: 60_000 });
  await expect(row).not.toHaveAttribute("data-error", "true");
  return row;
}

async function expectWithinRules(row: Locator) {
  const number = async (attribute: string) => Number(await row.getAttribute(attribute));
  // * Siempre WebP: el canvas o, si el navegador no lo genera (Safari), WebAssembly.
  await expect(row).toHaveAttribute("data-main-type", "image/webp");
  expect(await number("data-main-bytes")).toBeLessThanOrEqual(rules.maxPhotoBytes);
  expect(await number("data-main-dimension")).toBeLessThanOrEqual(rules.maxPhotoDimension);
  expect(await number("data-thumb-bytes")).toBeLessThanOrEqual(rules.thumbMaxBytes);
  expect(await number("data-thumb-dimension")).toBeLessThanOrEqual(rules.thumbDimension);
}

test.describe("compresión de fotos", () => {
  test.skip(!config.modules.wall, "El condominio no tiene el muro.");

  test.beforeEach(async ({ page, browserName }) => {
    /**
     * ! WebKit aplica `upgrade-insecure-requests` también a http://localhost (Chromium no) y pediría los scripts por
     * ! HTTPS. Solo en esta prueba local se quita esa directiva; en producción la app siempre va por HTTPS.
     */
    if (browserName === "webkit") {
      await page.route(/^http:/, async (route) => {
        const response = await route.fetch();
        const headers = response.headers();
        const csp = headers["content-security-policy"];
        if (csp) headers["content-security-policy"] = csp.replace(/;?\s*upgrade-insecure-requests/, "");
        await route.fulfill({ response, headers });
      });
    }
    await actAs(page, { role: "committee" });
    await page.goto("/muro/diagnostico-fotos");
    await expect(page.getByRole("heading", { name: "Diagnóstico de fotos" })).toBeVisible();
  });

  test.afterEach(async ({ page }) => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("una foto de cámara queda bajo el límite, con su miniatura, en el Web Worker", async ({ page }) => {
    const row = await compress(page, "camara.jpg", await cameraPhoto(), "image/jpeg");
    await expectWithinRules(row);
    await expect(row).toHaveAttribute("data-where", "worker");
    // * Se redujo al lado máximo (no se achicó de más: el ruido se resuelve bajando la calidad primero).
    expect(Number(await row.getAttribute("data-main-dimension"))).toBe(rules.maxPhotoDimension);
  });

  test("una captura de pantalla (PNG) queda bajo el límite", async ({ page }) => {
    const row = await compress(page, "captura.png", await screenshot(), "image/png");
    await expectWithinRules(row);
  });

  test("sin el Web Worker, comprime en la página", async ({ page }) => {
    await page.getByLabel("Comprimir en el Web Worker").uncheck();
    const row = await compress(page, "camara.jpg", await cameraPhoto(), "image/jpeg");
    await expectWithinRules(row);
    await expect(row).toHaveAttribute("data-where", "page");
  });

  test("un archivo que no es imagen muestra un error claro", async ({ page }) => {
    await page.getByLabel("Fotos para probar").setInputFiles({
      name: "nota.heic",
      mimeType: "image/heic",
      buffer: Buffer.from("no es una imagen"),
    });
    const row = page.getByRole("list", { name: "Resultados" }).getByRole("listitem").last();
    await expect(row).toHaveAttribute("data-error", "true");
    await expect(row).toContainText(/HEIC|No se pudo leer la foto/);
  });
});
