import { expect, test } from "@playwright/test";
import { CRITICAL } from "./env";
import { actAs } from "./session";
import { demo, notification } from "./site";

/** Cada proyecto (móvil y escritorio) agrega su propia cuenta: corren en paralelo contra el mismo almacenamiento. */
const tagFor = (projectName: string) => (projectName === "mobile" ? "Movil" : "Escritorio");

test.describe("personal", () => {
  test("solo el super administrador la ve", async ({ page }) => {
    await actAs(page, { role: "admin" });
    await page.goto("/administracion/personal");
    await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
  });

  test(
    "el super administrador ve quién ingresó y agrega y da de baja personal",
    { tag: CRITICAL },
    async ({ page }, testInfo) => {
      const name = `Conserje ${tagFor(testInfo.project.name)}`;
      const superadmin = demo.residents.find((resident) => resident.role === "superadmin");
      const committee = demo.residents.find((resident) => resident.role === "committee");
      if (!superadmin || !committee) throw new Error("demo.ts no tiene super administrador o comité.");

      await actAs(page, { role: "superadmin" });
      await page.goto("/administracion");
      await page.getByRole("link", { name: /Conserjería, administración y comité/ }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Equipo del condominio" })).toBeVisible();

      // * El super administrador acaba de ingresar; el comité aparece aparte, solo para ver.
      await expect(page.getByRole("article", { name: superadmin.name })).toContainText("Último ingreso:");
      await expect(page.getByRole("list", { name: "Comité" })).toContainText(committee.name);

      // * Una cuenta nueva, sin vivienda, aún no ingresa.
      const add = page.getByRole("region", { name: "Agregar cuenta del equipo" });
      await add.getByRole("heading", { name: "Agregar cuenta del equipo" }).click();
      await expect(add.getByLabel("Relación con la vivienda")).toHaveCount(0);
      await add.getByLabel("Nombre completo").fill(name);
      await add.getByLabel(/^Correo/).fill(`${name.replace(" ", "-").toLowerCase()}@demo.invalid`);
      await add.getByLabel("Perfil en la app").selectOption({ label: "Conserjería" });
      await add.getByRole("button", { name: "Agregar cuenta" }).click();
      await expect(notification(page, `${name} quedó en el equipo.`)).toBeVisible();
      const card = page.getByRole("article", { name });
      await expect(card).toContainText("Nunca ha ingresado");

      // * Se va del condominio: se da de baja y se puede reactivar.
      await card.getByRole("button", { name: `Opciones de ${name}` }).click();
      await card.getByRole("button", { name: "Dar de baja" }).click();
      await card.getByRole("button", { name: "Sí, dar de baja" }).click();
      await expect(page.getByRole("article", { name })).toHaveCount(0);
      await page.getByRole("button", { name: `Reactivar a ${name}` }).click();
      await expect(page.getByRole("article", { name })).toBeVisible();
    },
  );
});
