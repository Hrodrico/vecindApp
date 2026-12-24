import { expect, test, type BrowserContext } from "@playwright/test";
import { backend, CRITICAL } from "./env";
import { logIn } from "./session";
import { demo } from "./site";

/**
 * * Vida de la sesión contra Supabase: se renueva sola al vencer (src/proxy.ts) y se cierra de verdad. Cada test entra
 * * con su propia persona, que ninguna otra spec usa: renovar o cerrar la sesión invalida la de los demás workers.
 */
function residentOf(unitIndex: number) {
  const unit = demo.units[unitIndex];
  const person = demo.residents.find((resident) => resident.unitId === unit.id && resident.role === "resident");
  if (!person?.email) throw new Error(`demo.ts no tiene un vecino con correo en ${unit.label}.`);
  return person;
}

type StoredSession = { expires_at: number; refresh_token: string };
const PREFIX = "base64-";

/** Las cookies de la sesión: van en partes (`….0`, `….1`) cuando no caben en una. */
async function sessionCookies(context: BrowserContext) {
  const cookies = await context.cookies();
  return cookies
    .filter(({ name }) => /^sb-.+-auth-token(\.\d+)?$/.test(name))
    .toSorted((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
}

async function readSession(context: BrowserContext): Promise<StoredSession> {
  const value = (await sessionCookies(context)).map((cookie) => cookie.value).join("");
  expect(value.startsWith(PREFIX)).toBe(true);
  return JSON.parse(Buffer.from(value.slice(PREFIX.length), "base64url").toString("utf8")) as StoredSession;
}

/** Deja la sesión como si hubiera pasado su hora de vigencia. La fecha tiene el mismo largo: calza en las mismas partes. */
async function expireSession(context: BrowserContext): Promise<void> {
  const parts = await sessionCookies(context);
  const session = { ...(await readSession(context)), expires_at: 1_000_000_000 };
  let rest = PREFIX + Buffer.from(JSON.stringify(session), "utf8").toString("base64url");
  await context.addCookies(
    parts.map((cookie, i) => {
      const value = i === parts.length - 1 ? rest : rest.slice(0, cookie.value.length);
      rest = rest.slice(value.length);
      return { ...cookie, value };
    }),
  );
}

test.describe("vida de la sesión", () => {
  test.skip(backend === "demo", "En modo demo no hay cuentas.");

  test("una sesión vencida se renueva sola y queda guardada", { tag: CRITICAL }, async ({ page, context }) => {
    await logIn(page, residentOf(44).email!);
    const before = await readSession(context);
    await expireSession(context);

    await page.goto("/perfil");
    await expect(page).toHaveURL(/\/perfil$/);
    const after = await readSession(context);
    expect(after.expires_at).toBeGreaterThan(Date.now() / 1000);
    expect(after.refresh_token).not.toBe(before.refresh_token);

    // * Con la renovada sigue adentro.
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: /^Hola,/ })).toBeVisible();
  });

  test("al cerrar sesión vuelve al ingreso y ya no entra", { tag: CRITICAL }, async ({ page, context }) => {
    const person = residentOf(45);
    await logIn(page, person.email!);
    await page.goto("/");
    await page
      .getByRole("banner")
      .getByLabel(/^Cuenta de /)
      .click();
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/ingresar$/);
    expect((await sessionCookies(context)).filter((cookie) => cookie.value)).toEqual([]);
    await page.goto("/perfil");
    await expect(page).toHaveURL(/\/ingresar$/);
  });
});
