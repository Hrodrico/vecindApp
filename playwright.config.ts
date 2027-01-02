import { execSync } from "node:child_process";
import { defineConfig, devices } from "@playwright/test";
import { CAMERA_VIDEO } from "./e2e/camera";
import { backend, BASE_URL, CRITICAL, PORT } from "./e2e/env";

/**
 * * Con E2E_BACKEND=supabase, la app apunta a Supabase local. Toma la URL y la publishable key del
 * * entorno (CI) o de `supabase status` (local). Nunca las de .env.local, que pueden ser las del remoto.
 */
function supabaseEnv(): Record<string, string> {
  let url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  let key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  let secret = process.env.SUPABASE_SECRET_KEY;
  if (!process.env.CI) {
    const status = JSON.parse(
      execSync("supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }),
    ) as {
      API_URL: string;
      PUBLISHABLE_KEY: string;
      SECRET_KEY: string;
    };
    url = status.API_URL;
    key = status.PUBLISHABLE_KEY;
    secret = status.SECRET_KEY;
  }
  if (!url || !key)
    throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY de Supabase local.");
  return {
    DEMO_MODE: "false",
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
    // * La huella de los conserjes completa el registro con la clave secreta (la de Supabase local, nunca la real).
    ...(secret && { SUPABASE_SECRET_KEY: secret }),
    // * Los correos de la app (ej: aviso de cancelación) también van a Mailpit, nunca a un SMTP real.
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: "54325",
    SMTP_USER: "",
    SMTP_PASSWORD: "",
    EMAIL_FROM_ADDRESS: "comunitara@example.com",
  };
}

const supabase = backend === "supabase";
/** `npm run guide:screenshots`: solo el generador de capturas de la guía de uso, nunca en el CI. */
const guideShots = process.env.GUIDE_SHOTS === "true";
/** Specs que no son tests del set normal. */
const notTests = /guide-screenshots\.spec/;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  /**
   * * En CI, Playwright usa por defecto la mitad de los núcleos (1 en el runner de 2 núcleos). Los tests
   * * esperan sobre todo al servidor y al navegador, así que 3 aprovechan mejor la máquina.
   */
  workers: process.env.CI ? 3 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  // * Contra Supabase, solo los flujos críticos: equilibrio entre cobertura y duración del CI.
  grep: supabase && !guideShots ? new RegExp(CRITICAL) : undefined,
  // * Arma el video de la cámara falsa antes de abrir los navegadores (proyecto "camera").
  globalSetup: supabase || guideShots ? undefined : "./e2e/camera.ts",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
  },
  projects: guideShots
    ? [{ name: "guide", testMatch: notTests, use: { ...devices["Desktop Chrome"] } }]
    : supabase
      ? [
          { name: "mobile", use: { ...devices["Pixel 7"] }, testIgnore: [/concierge-fingerprint\.spec/, notTests] },
          /**
           * * Después de los demás, no a la vez: la cuenta de la caseta tiene un solo conserje de turno y la base cierra
           * * el turno del anterior, así que dos tests que se identifican se lo cerrarían entre ellos.
           */
          {
            name: "fingerprint",
            testMatch: /concierge-fingerprint\.spec/,
            use: { ...devices["Pixel 7"] },
            dependencies: ["mobile"],
          },
        ]
      : [
          { name: "mobile", use: { ...devices["Pixel 7"] }, testIgnore: [/id-scan\.spec/, notTests] },
          { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: [/id-scan\.spec/, notTests] },
          // * Compresión de fotos en WebKit (motor de Safari): su canvas no genera WebP y se usa WebAssembly.
          { name: "webkit", testMatch: /photo-compression\.spec/, use: { ...devices["iPhone 15"] } },
          // * Escanear la cédula: Chromium con una cámara falsa que muestra una cédula ficticia (e2e/camera.ts).
          {
            name: "camera",
            testMatch: /id-scan\.spec/,
            use: {
              ...devices["Desktop Chrome"],
              permissions: ["camera"],
              launchOptions: {
                args: [
                  "--use-fake-ui-for-media-stream",
                  "--use-fake-device-for-media-stream",
                  `--use-file-for-fake-video-capture=${CAMERA_VIDEO}`,
                ],
              },
            },
          },
        ],
  // Contra el build de producción: así se prueban Cache Components y el prerender reales.
  // En CI el build ya lo hizo un paso previo del workflow.
  webServer: {
    command: process.env.CI ? `npm run start -- --port ${PORT}` : `npm run build && npm run start -- --port ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    /**
     * * Modo demo: entra sin login y elige perfil y vivienda con cookies (ver e2e/session.ts).
     * ! Siempre el directorio ficticio, aunque el equipo tenga el real en private/: las capturas de la guía se
     * ! versionan y van en el PDF, así que nunca deben mostrar datos reales.
     */
    env: supabase ? supabaseEnv() : { DEMO_MODE: "true", DEMO_FICTITIOUS_DIRECTORY: "true" },
  },
});
