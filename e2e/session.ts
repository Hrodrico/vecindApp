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
 *   con el código que llega a Mailpit. La sesión se guarda por worker para no pedir un código por test.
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
  const saved = sessions.get(person.email);
  if (saved) await context.addCookies(saved);
  else sessions.set(person.email, await logIn(page, person.email));
  if (who.unitId) await context.addCookies([{ name: "active_unit", value: who.unitId, url: BASE_URL }]);
}

/** Cookies de sesión de Supabase por correo (cada worker tiene las suyas). */
const sessions = new Map<string, Cookie[]>();

/** Persona del seed (generado desde demo.ts) con ese perfil y vivienda. */
function seedPerson({ role = "resident", unitId }: Who) {
  const person = demo.residents.find((resident) => resident.role === role && (!unitId || resident.unitId === unitId));
  if (!person) {
    throw new Error(`demo.ts no tiene una persona con perfil ${role}${unitId ? ` en ${unitId}` : ""}: con Supabase, los E2E solo entran como personas del seed.`);
  }
  return person;
}

/** Ingresa por /ingresar como cualquier persona: correo, código de Mailpit y listo. */
async function logIn(page: Page, email: string): Promise<Cookie[]> {
  await mailpit("DELETE", email);
  await page.goto("/ingresar");
  await page.getByLabel("Correo").fill(email);
  await page.getByRole("button", { name: "Enviarme un código" }).click();
  await expect(page.getByLabel("Código de 6 dígitos")).toBeVisible();

  let code = "";
  await expect
    .poll(async () => (code = await readCode(email)), { message: `No llegó el código a ${email} (¿Mailpit en ${MAILPIT_URL}?)` })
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
  const message = (await (await fetch(`${MAILPIT_URL}/api/v1/message/${latest.ID}`)).json()) as { Text: string; HTML: string };
  // * La plantilla es solo HTML: sin etiquetas (los colores de los estilos quedan fuera) el único número de 6 dígitos es el código.
  const text = message.Text || message.HTML.replace(/<[^>]*>/g, " ");
  return text.match(/\b\d{6}\b/)?.[0] ?? "";
}

/** Busca (GET) o borra (DELETE) los correos de una dirección en Mailpit. */
export function mailpit(method: "GET" | "DELETE", email: string) {
  return fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`, { method });
}
