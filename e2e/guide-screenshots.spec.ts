import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import type { ResidentRole } from "../src/types/content";
import {
  guideDevice,
  guideImageSizes,
  guideSections,
  GUIDE_IMAGE_DIR,
  GUIDE_PDF_IMAGE_DIR,
  GUIDE_PDF_PHONE_RATIO,
} from "../src/lib/guide";
import { backend } from "./env";
import { actAs } from "./session";

/**
 * * Capturas de la guía de uso (/ayuda): no es un test, es un generador. Corre solo con `npm run guide:screenshots`
 * * (proyecto "guide" de Playwright, fuera del CI) contra el build en modo demo, con datos ficticios. Guarda cada
 * * captura en public/guia/<id>.webp y, para el PDF (que no admite WebP), en src/assets/guia-pdf/<id>.jpg; se versionan. Volver a correrlo cuando cambie una pantalla de la guía.
 */

type Shot = {
  role: ResidentRole;
  path: string;
  /** Lo que debe quedar arriba en la captura (ej: el formulario, bajo las normas). */
  scrollTo?: (page: Page) => ReturnType<Page["locator"]>;
};

const shots: Record<string, Shot> = {
  // * El modo demo no tiene ingreso: esta y la de la caseta salen aparte (ver `SIGN_IN`).
  ingresar: { role: "resident", path: "/ingresar" },
  perfil: { role: "resident", path: "/perfil" },
  reservar: {
    role: "resident",
    path: "/estacionamientos",
    // * El formulario, bajo las normas (que la guía ya menciona).
    scrollTo: (page) =>
      page.locator("form").filter({ has: page.getByRole("button", { name: "Reservar", exact: true }) }),
  },
  encomiendas: { role: "resident", path: "/encomiendas" },
  notificaciones: { role: "resident", path: "/notificaciones" },
  visitas: { role: "resident", path: "/visitas" },
  "visitas-frecuentes": { role: "resident", path: "/visitas/frecuentes" },
  solicitudes: { role: "resident", path: "/solicitudes/mantencion/reportar" },
  certificado: { role: "resident", path: "/solicitudes/certificado-residencia" },
  mascotas: { role: "resident", path: "/mascotas" },
  avisos: { role: "resident", path: "/avisos" },
  comunidad: { role: "resident", path: "/comunidad" },
  indicadores: { role: "resident", path: "/indicadores" },
  "admin-inicio": { role: "admin", path: "/administracion" },
  "admin-vecinos": { role: "admin", path: "/administracion/vecinos" },
  "admin-conserjes": { role: "admin", path: "/administracion/conserjes" },
  "admin-solicitudes": { role: "admin", path: "/solicitudes/mantencion" },
  "admin-avisos": { role: "admin", path: "/avisos/nuevo" },
  "admin-estacionamientos": { role: "admin", path: "/estacionamientos/ocupacion" },
  "admin-libro": { role: "admin", path: "/libro" },
  "admin-indicadores": { role: "admin", path: "/indicadores" },
  "admin-comite": { role: "admin", path: "/administracion/comite" },
  "admin-privacidad": { role: "admin", path: "/administracion/privacidad" },
  "caseta-ingresar": { role: "concierge", path: "/ingresar" },
  "caseta-visitas": { role: "concierge", path: "/visitas" },
  "caseta-estacionamientos": { role: "concierge", path: "/estacionamientos/ocupacion" },
  "caseta-encomiendas": { role: "concierge", path: "/encomiendas" },
  "caseta-avisos": { role: "concierge", path: "/avisos/nuevo" },
  "caseta-libro": { role: "concierge", path: "/libro" },
};

/**
 * * Las únicas capturas que no salen del modo demo, que entra sin login: con Supabase local encendido,
 * * `E2E_BACKEND=supabase npm run guide:screenshots`. Solo abren la página, sin iniciar sesión ni tocar la base.
 */
const SIGN_IN = ["ingresar", "caseta-ingresar"];

const OUTPUT = join("public", GUIDE_IMAGE_DIR);
/** Calidad de WebP: el texto de las pantallas se lee bien y cada captura pesa decenas de KB. */
const QUALITY = 0.8;

/** Pasa la captura a WebP o JPG con el canvas del propio navegador: sin dependencias nuevas. */
async function convert(page: Page, png: Buffer, type: "image/webp" | "image/jpeg"): Promise<Buffer> {
  const dataUrl = await page.evaluate(
    async ({ base64, quality, type }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${base64}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext("2d")!.drawImage(image, 0, 0);
      return canvas.toDataURL(type, quality);
    },
    { base64: png.toString("base64"), quality: QUALITY, type },
  );
  return Buffer.from(dataUrl.split(",")[1], "base64");
}

test.describe("capturas de la guía", () => {
  test("todas las secciones con captura tienen cómo sacarla", () => {
    const declared = guideSections.filter((section) => section.image).map(({ id }) => id);
    expect(declared.sort()).toEqual(Object.keys(shots).sort());
  });

  for (const section of guideSections.filter((item) => item.image)) {
    const shot = shots[section.id];
    if (!shot) continue;
    test(section.id, async ({ browser }) => {
      test.skip(SIGN_IN.includes(section.id) !== (backend === "supabase"), "Sale con el otro modo");
      const device = guideDevice(section.audience);
      const { width, height } = guideImageSizes[device];
      // * El celular al doble de densidad (824 px de ancho reales para 412 de pantalla); el computador, tal cual.
      const scale = device === "mobile" ? 2 : 1;
      const context = await browser.newContext({
        viewport: { width: width / scale, height: height / scale },
        deviceScaleFactor: scale,
        isMobile: device === "mobile",
        hasTouch: device === "mobile",
        colorScheme: "light",
      });
      const page = await context.newPage();
      if (!SIGN_IN.includes(section.id)) await actAs(page, { role: shot.role });
      await page.goto(shot.path);
      await page.waitForLoadState("networkidle");
      // * Sin esqueletos de carga a la vista.
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      if (shot.scrollTo) {
        // * Bajo el header fijo (4rem), no tapado por él.
        await shot.scrollTo(page).evaluate((element) => window.scrollTo(0, element.getBoundingClientRect().top - 80));
      }
      // * La guía muestra la app real: sin el chip "Demo" del header (las capturas salen del modo demo).
      await page.locator("[data-demo-chip]").evaluateAll((chips) => chips.forEach((chip) => chip.remove()));
      await mkdir(OUTPUT, { recursive: true });
      const capture = () => page.screenshot({ animations: "disabled", caret: "hide" });
      const png = await capture();
      if (device === "mobile") {
        await page.setViewportSize({
          width: width / scale,
          height: Math.round((width / scale) * GUIDE_PDF_PHONE_RATIO),
        });
      }
      const pdfPng = device === "mobile" ? await capture() : png;
      await mkdir(GUIDE_PDF_IMAGE_DIR, { recursive: true });
      await writeFile(join(OUTPUT, `${section.id}.webp`), await convert(page, png, "image/webp"));
      await writeFile(join(GUIDE_PDF_IMAGE_DIR, `${section.id}.jpg`), await convert(page, pdfPng, "image/jpeg"));
      await context.close();
    });
  }
});
