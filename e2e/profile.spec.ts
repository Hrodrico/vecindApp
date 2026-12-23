import { expect, test } from "@playwright/test";
import { CRITICAL } from "./env";
import { actAs } from "./session";
import { config, demo, notification, newPlateField } from "./site";

/**
 * * Móvil y escritorio corren en paralelo contra el mismo almacenamiento en memoria: cada proyecto usa
 * * su vivienda (propietario, titular de sus patentes), su celular y su patente.
 */
function fixtureFor(projectName: string) {
  const mobile = projectName === "mobile";
  return {
    unit: demo.units[mobile ? 37 : 38],
    phone: mobile ? "9 4444 1111" : "9 5555 2222",
    plate: mobile ? "PFRT-12" : "PFRT-34",
  };
}

test.describe("mi perfil", () => {
  test("el vecino cambia su celular y las patentes de su vivienda", { tag: CRITICAL }, async ({ page }, testInfo) => {
    const { unit, phone, plate } = fixtureFor(testInfo.project.name);
    await actAs(page, { unitId: unit.id });
    await page.goto("/");

    // * Se llega desde el menú de la cuenta (o el panel "Demo").
    await page.locator(`header summary[aria-label^="Modo demo"], header summary[aria-label^="Cuenta de"]`).click();
    await page.getByRole("link", { name: "Ver perfil" }).click();
    await expect(page).toHaveURL(/\/perfil$/);
    await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();

    // * Sin celular guardado parte editando (con uno, se abre con "Editar"). Vacío no se envía: error bajo el campo.
    const edit = page.getByRole("button", { name: "Editar celular" });
    if (await edit.isVisible()) await edit.click();
    const field = page.getByLabel("Celular", { exact: true });
    await field.fill("");
    await page.getByRole("button", { name: "Guardar celular" }).click();
    await expect(field).toHaveAccessibleDescription(/Este campo es requerido/);
    await expect(field).toBeFocused();

    await field.fill(phone.replace(/ /g, ""));
    await page.getByRole("button", { name: "Guardar celular" }).click();
    await expect(notification(page, `Celular cambiado a ${phone}`)).toBeVisible();
    // * Guardado, se ve como dato; "Editar" lo abre y "Cancelar" vuelve sin cambiarlo.
    const data = page.getByRole("region", { name: "Tus datos" });
    await expect(data).toContainText(phone);
    await edit.click();
    await field.fill("");
    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(field).toHaveCount(0);
    await page.reload();
    await expect(data).toContainText(phone);

    const plates = page.getByRole("region", { name: `Patentes de ${unit.label}` });
    await (await newPlateField(plates)).fill(plate);
    await plates.getByRole("button", { name: "Agregar patente" }).click();
    await expect(page.getByRole("list", { name: `Patentes de ${unit.label}` })).toContainText(plate);

    await page.getByRole("button", { name: `Quitar la patente ${plate}` }).click();
    await expect(notification(page, `Patente ${plate} quitada`)).toBeVisible();
    await expect(page.getByRole("button", { name: `Quitar la patente ${plate}` })).toHaveCount(0);
  });

  test("la administración ve el aviso a conserjería, que parte apagado", async ({ page }) => {
    test.skip(!config.features.contactChangeConcierge, "El condominio no tiene el aviso a conserjería.");
    await actAs(page, { role: "admin" });
    await page.goto("/administracion");
    await expect(page.getByRole("switch", { name: /Avisar a conserjería los cambios de contacto/ })).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });
});
