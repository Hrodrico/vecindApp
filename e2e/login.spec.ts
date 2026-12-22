import { expect, test } from "@playwright/test";
import { backend, CRITICAL } from "./env";
import { mailpit, readCode } from "./session";
import { demo } from "./site";

/**
 * * Login con código al correo, de punta a punta: Supabase Auth, el Auth Hook que solo deja entrar
 * * a los correos de `people`, la plantilla del correo (Mailpit) y la sesión de la app.
 */
test.describe("ingreso con código", () => {
  test.skip(backend === "demo", "En modo demo no hay login: /ingresar solo enlaza a la app.");

  test(
    "un correo habilitado entra con el código; uno que no está en la lista, no",
    { tag: CRITICAL },
    async ({ page }) => {
      const resident = demo.residents.find((person) => person.role === "resident");
      if (!resident) throw new Error("demo.ts no tiene vecinos.");

      // * Un correo que no está en people: el Auth Hook lo rechaza y su mensaje se muestra.
      await page.goto("/ingresar");
      await page.getByLabel("Correo").fill("nadie@demo.invalid");
      await page.getByRole("button", { name: "Enviar código de acceso" }).click();
      await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
      await expect(page.getByLabel("Código de 6 dígitos")).toHaveCount(0);

      // * Un código equivocado no deja entrar; el correcto, sí.
      await mailpit("DELETE", resident.email);
      await page.goto("/ingresar");
      await page.getByLabel("Correo").fill(resident.email);
      await page.getByRole("button", { name: "Enviar código de acceso" }).click();
      let code = "";
      await expect.poll(async () => (code = await readCode(resident.email))).toMatch(/^\d{6}$/);
      await page.getByLabel("Código de 6 dígitos").fill(code === "000000" ? "111111" : "000000");
      await page.getByRole("button", { name: "Ingresar" }).click();
      await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
      await expect(page).toHaveURL(/\/ingresar/);
      // * React vacía el formulario al terminar la acción: se espera para no escribir antes y perder el código.
      await expect(page.getByLabel("Código de 6 dígitos")).toHaveValue("");

      await page.getByLabel("Código de 6 dígitos").fill(code);
      await page.getByRole("button", { name: "Ingresar" }).click();
      await expect(page).not.toHaveURL(/\/ingresar/);
      await expect(page.getByRole("heading", { level: 1, name: /^Hola,/ })).toBeVisible();
    },
  );
});
