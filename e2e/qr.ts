import { expect, type Locator } from "@playwright/test";
import jsQR from "jsqr";
import sharp from "sharp";

/** Lee una imagen con un QR, como lo haría la cámara de un celular. */
export async function readQr(image: Buffer | string): Promise<string | undefined> {
  const { data, info } = await sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data;
}

/** Lo que se ve en pantalla, con el logo de la comunidad al centro, se lee y dice lo que debe. */
export async function expectReadableQr(qr: Locator) {
  const code = await qr.getAttribute("data-code");
  // * Al centro, la barra de abajo no lo tapa; el plazo espera a que se cierre la notificación que quedó encima.
  await qr.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await expect.poll(async () => readQr(await qr.screenshot()), { timeout: 15_000 }).toBe(code);
}
