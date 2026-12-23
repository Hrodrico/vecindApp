import { expect, test } from "@playwright/test";
import { backend, CRITICAL } from "./env";
import { actAs } from "./session";
import { demo, newPlateField, notification } from "./site";

test.describe("auditoría", () => {
  test("solo el super administrador la ve", async ({ page }) => {
    await actAs(page, { role: "admin" });
    await page.goto("/administracion/auditoria");
    await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();

    await actAs(page, { role: "superadmin" });
    await page.goto("/administracion");
    await page.getByRole("link", { name: /Quién cambió o borró qué/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Auditoría" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Editó y borró" })).toHaveAttribute("aria-current", "page");
  });

  test("muestra quién borró una patente, con el antes", { tag: CRITICAL }, async ({ page }, testInfo) => {
    test.skip(backend === "demo", "La auditoría la escribe la base de datos: en modo demo no hay.");
    const unit = demo.units[22 + (testInfo.project.name === "mobile" ? 0 : 1)];
    const plate = testInfo.project.name === "mobile" ? "AUMV10" : "AUES10";
    const shown = `${plate.slice(0, 4)}-${plate.slice(4)}`;

    // * La administración agrega y borra una patente.
    await actAs(page, { role: "admin" });
    // * Desde el listado: con Supabase, la vivienda tiene otro id que en demo.ts.
    await page.goto("/administracion/vecinos");
    await page.getByLabel("Buscar por casa, nombre, correo o patente").fill(unit.label);
    await page.getByRole("link", { name: `Editar ${unit.label}`, exact: true }).click();
    await (await newPlateField(page)).fill(shown);
    await page.getByRole("button", { name: "Agregar patente" }).click();
    await page.getByRole("button", { name: `Quitar la patente ${shown}` }).click();
    await expect(page.getByRole("button", { name: `Quitar la patente ${shown}` })).toHaveCount(0);
    await expect(notification(page, `Patente ${shown} eliminada.`)).toBeVisible();

    // * El super administrador ve quién la borró y lo que había.
    await actAs(page, { role: "superadmin" });
    await page.goto("/administracion/auditoria?accion=borrados&area=vecinos");
    const change = page.getByRole("list", { name: "Cambios" }).getByRole("listitem").filter({ hasText: shown });
    await expect(change).toContainText(
      `Administración demo (Administración) borró la patente ${shown} · ${unit.label}`,
    );
    await change.getByText(/^Ver cambios/).click();
    await expect(change).toContainText(unit.label);
  });
});
