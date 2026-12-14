import { expect, test } from "@playwright/test";
import { CRITICAL } from "./env";
import { actAs } from "./session";
import { config, demo, notification } from "./site";

/** * Cada proyecto usa su vivienda y su RUT, que no se repiten en otro spec (ver frequent-visitors.spec.ts). */
function fixtureFor(projectName: string) {
  const mobile = projectName === "mobile";
  return {
    unit: demo.units[mobile ? 8 : 9],
    name: mobile ? "Movil" : "Escritorio",
    rut: mobile ? "66.666.666-6" : "77.777.777-7",
  };
}

test.describe("visitas autorizadas con QR", () => {
  test.skip(!config.modules.visitors || !config.features.visitorsPass, "El condominio no autoriza visitas con QR.");

  test(
    "la vivienda autoriza a una visita, la caseta la encuentra y a la vivienda le llega el aviso",
    { tag: CRITICAL },
    async ({ page }, testInfo) => {
      const { unit, name, rut } = fixtureFor(testInfo.project.name);
      const fullName = `${name} Autorizada`;

      await actAs(page, { unitId: unit.id });
      await page.goto("/visitas");
      await page.getByRole("link", { name: /Autorizar una visita/ }).click();
      await expect(page).toHaveURL(/\/visitas\/autorizadas$/);
      await page.getByLabel("Nombre", { exact: true }).fill(name);
      await page.getByLabel("Apellido", { exact: true }).fill("Autorizada");
      await page.getByLabel("RUT", { exact: true }).fill(rut);
      if (config.visitors.phone !== "hidden") await page.getByLabel(/^Teléfono/).fill("912345678");
      await page.getByRole("checkbox", { name: /llam/ }).check();
      await page.getByRole("button", { name: "Autorizar visita", exact: true }).click();
      await expect(notification(page, `Visita de ${fullName} autorizada`)).toBeVisible();

      // * El QR lleva solo un código: ni el nombre ni el RUT.
      const card = page.getByRole("article", { name: fullName });
      await card.getByText("Ver QR").click();
      await expect(card.getByRole("img", { name: `QR de ${fullName}` })).toHaveAttribute(
        "data-code",
        /^acceso-previo:[0-9a-f-]{36}$/,
      );

      // * La caseta la elige en la lista de esperadas: no hay que escribir nada.
      await actAs(page, { role: "concierge" });
      await page.goto("/visitas");
      const expected = page.getByRole("button", { name: new RegExp(`${unit.label} · ${fullName}`) });
      await expected.click();
      await expect(page.getByLabel("RUT", { exact: true })).toHaveValue(rut);
      if (config.visitors.phone !== "hidden") await expect(page.getByLabel(/^Teléfono/)).toHaveValue("9 1234 5678");
      await expect(page.getByText(`No llames a ${unit.label}.`)).toBeVisible();
      await page.getByRole("button", { name: "Registrar ingreso" }).click();
      await expect(notification(page, "Ingreso registrado")).toContainText("(autorizada)");
      await expect(expected).toHaveCount(0);

      const row = page
        .getByRole("region", { name: /Dentro del condominio/ })
        .getByRole("listitem")
        .filter({ hasText: `${fullName} · ${unit.label}` });
      await expect(row).toContainText("Autorizada");
      await row.getByRole("button", { name: `Registrar salida de ${fullName}` }).click();
      await expect(notification(page, "Salida registrada")).toBeVisible();

      // * Pidió que no la llamen: se entera por la campana.
      await actAs(page, { unitId: unit.id });
      await page.goto("/notificaciones");
      await expect(page.getByRole("button", { name: new RegExp(`Llegó ${fullName}`) })).toBeVisible();
      await page.goto("/visitas/autorizadas");
      await expect(page.getByRole("article", { name: fullName })).toContainText("Entró:");
    },
  );

  test("la vivienda anula una autorización y deja de estar en la lista de la caseta", async ({ page }, testInfo) => {
    const { unit, name } = fixtureFor(testInfo.project.name);
    const fullName = `${name} Anulada`;
    await actAs(page, { unitId: unit.id });
    await page.goto("/visitas/autorizadas");
    // * El formulario parte abierto solo con la lista vacía: depende de si el otro test ya autorizó a alguien.
    const form = page.locator("details", { has: page.getByRole("heading", { name: "Autorizar visita" }) });
    await expect(form).toBeVisible();
    if ((await form.getAttribute("open")) === null) await form.locator("summary").click();
    await page.getByLabel("Nombre", { exact: true }).fill(name);
    await page.getByLabel("Apellido", { exact: true }).fill("Anulada");
    await page.getByRole("checkbox", { name: /extranjero \(sin RUT/ }).check();
    await page.getByLabel("Pasaporte o documento").fill(`ANULA${name.toUpperCase().slice(0, 4)}1`);
    await page.getByRole("button", { name: "Autorizar visita", exact: true }).click();
    const card = page.getByRole("article", { name: fullName });
    await card.getByRole("button", { name: `Opciones de ${fullName}` }).click();
    await page.getByRole("button", { name: "Anular autorización" }).click();
    await page.getByRole("button", { name: "Anular autorización" }).last().click();
    await expect(notification(page, `Autorización de ${fullName} anulada`)).toBeVisible();
    await expect(card).toHaveCount(0);

    await actAs(page, { role: "concierge" });
    await page.goto("/visitas");
    await expect(page.getByRole("button", { name: "Registrar ingreso" })).toBeVisible();
    await expect(page.getByRole("button", { name: new RegExp(fullName) })).toHaveCount(0);
  });
});
