import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { expect, type Cookie, type Page } from "@playwright/test";
import type { ResidentRole } from "../src/types/content";
import { backend, BASE_URL, MAILPIT_URL } from "./env";
import { demo } from "./site";

type Who = { role?: ResidentRole; unitId?: string };

/**
 * Entra como un perfil (vecino por defecto) y, si se indica, con una vivienda. Los specs lo usan
 * igual en los dos modos:
 * - demo: las cookies del panel "Demo" (demo_role, demo_unit).
 * - supabase: inicia sesión de verdad como la persona del seed con ese perfil (y esa vivienda),
 *   con el código que llega a Mailpit. Cada correo inicia sesión una sola vez por ejecución (ver `sessionFor`).
 */
export async function actAs(page: Page, who: Who = {}): Promise<void> {
  const context = page.context();
  if (backend === "demo") {
    await context.addCookies([{ name: "demo_role", value: who.role ?? "resident", url: BASE_URL }]);
    if (who.unitId) await context.addCookies([{ name: "demo_unit", value: who.unitId, url: BASE_URL }]);
    else await context.clearCookies({ name: "demo_unit" });
    return;
  }

  const person = seedPerson(who);
  await context.clearCookies();
  await context.addCookies(await sessionFor(page, person.email));
  if (who.unitId) await context.addCookies([{ name: "active_unit", value: who.unitId, url: BASE_URL }]);
}

/**
 * ! Una sola sesión por correo para toda la ejecución, compartida entre workers en un archivo: si dos
 * ! tests en paralelo pidieran un código para el mismo correo, Supabase rechaza el segundo (muy seguido)
 * ! y cada uno borraría el correo del otro en Mailpit. El primero inicia sesión (con un candado) y los
 * ! demás esperan y reutilizan sus cookies. Vive en test-results/, que Playwright vacía al empezar.
 */
const AUTH_DIR = join("test-results", ".auth");

async function sessionFor(page: Page, email: string): Promise<Cookie[]> {
  const file = join(AUTH_DIR, `${email}.json`);
  const lock = `${file}.lock`;
  await mkdir(AUTH_DIR, { recursive: true });
  for (;;) {
    const saved = await readFile(file, "utf8").catch(() => null);
    if (saved) return JSON.parse(saved) as Cookie[];
    // * mkdir es atómico: solo un worker toma el candado.
    const locked = await mkdir(lock).then(
      () => true,
      () => false,
    );
    if (locked) break;
    await sleep(200);
  }
  try {
    const cookies = await logIn(page, email);
    await writeFile(file, JSON.stringify(cookies));
    return cookies;
  } finally {
    await rm(lock, { recursive: true, force: true });
  }
}

/** Persona del seed (generado desde demo.ts) con ese perfil y vivienda. */
function seedPerson({ role = "resident", unitId }: Who) {
  const person = demo.residents.find((resident) => resident.role === role && (!unitId || resident.unitId === unitId));
  if (!person) {
    throw new Error(
      `demo.ts no tiene una persona con perfil ${role}${unitId ? ` en ${unitId}` : ""}: con Supabase, los E2E solo entran como personas del seed.`,
    );
  }
  return person;
}

/** Ingresa por /ingresar como cualquier persona: correo, código de Mailpit y listo. */
export async function logIn(page: Page, email: string): Promise<Cookie[]> {
  await mailpit("DELETE", email);
  await page.goto("/ingresar");
  await page.getByLabel("Correo").fill(email);
  await page.getByRole("button", { name: "Enviar código de acceso" }).click();
  await expect(page.getByLabel("Código de 6 dígitos")).toBeVisible();

  let code = "";
  await expect
    .poll(async () => (code = await readCode(email)), {
      message: `No llegó el código a ${email} (¿Mailpit en ${MAILPIT_URL}?)`,
    })
    .toMatch(/^\d{6}$/);
  await page.getByLabel("Código de 6 dígitos").fill(code);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).not.toHaveURL(/\/ingresar/);
  return page.context().cookies();
}

/** Código del último correo recibido por esa dirección, o "" si aún no llega. */
export async function readCode(email: string): Promise<string> {
  const search = (await (await mailpit("GET", email)).json()) as { messages: { ID: string }[] };
  const [latest] = search.messages;
  if (!latest) return "";
  const message = (await (await fetch(`${MAILPIT_URL}/api/v1/message/${latest.ID}`)).json()) as {
    Text: string;
    HTML: string;
  };
  // * La plantilla es solo HTML: sin etiquetas (los colores de los estilos quedan fuera) el único número de 6 dígitos es el código.
  const text = message.Text || message.HTML.replace(/<[^>]*>/g, " ");
  return text.match(/\b\d{6}\b/)?.[0] ?? "";
}

/** Busca (GET) o borra (DELETE) los correos de una dirección en Mailpit. */
export function mailpit(method: "GET" | "DELETE", email: string) {
  return fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`, { method });
}
