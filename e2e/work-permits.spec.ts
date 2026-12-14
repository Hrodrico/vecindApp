import { expect, test } from "@playwright/test";
import { CRITICAL } from "./env";
import { actAs } from "./session";
import { config, demo, notification } from "./site";

/** * Cada proyecto usa su vivienda y su estacionamiento, que no se reservan en otro spec (ver app.spec.ts). */
function fixtureFor(projectName: string) {
  const index = projectName === "mobile" ? 0 : 1;
  const spots = config.parking.spots.filter((spot) => !spot.accessible);
  return { unit: demo.units[12 + index], spot: spots[4 + index] };
}

test.describe("permiso por obra", () => {
  test.skip(!config.modules.parking || !config.features.parkingWorkPermit, "El condominio no da permisos por obra.");

  test(
    "la vivienda lo registra, la caseta lo ve y la administración lo extiende y lo anula",
    { tag: CRITICAL },
    async ({ page }, testInfo) => {
      const { unit, spot } = fixtureFor(testInfo.project.name);
      const description = `Cambio de piso ${testInfo.project.name}`;

      await actAs(page, { unitId: unit.id });
      await page.goto("/estacionamientos");
      await page.getByRole("heading", { name: "¿Tienes una obra en tu casa?" }).click();
      if (config.parking.workRules) await expect(page.getByText(config.parking.workRules.message)).toBeVisible();
      // * Sin la autorización de la obra no se registra.
      await page.getByRole("button", { name: "Registrar permiso" }).click();
      await expect(page.getByText("Primero pide ambas autorizaciones a la administración.")).toBeVisible();
      await page.getByRole("checkbox", { name: /Declaro que la administración/ }).check();
      await page.getByLabel("En qué consiste la obra").fill(description);
      // * Parte pasado mañana: no se cruza con las reservas de los demás tests, que son de hoy y mañana.
      await page.getByLabel("Primer día").selectOption({ index: 2 });
      await page.getByLabel("Último día").selectOption({ index: 1 });
      await page.getByLabel("Patente del vehículo").fill("BBCC12");
      const form = page.locator("form", { has: page.getByLabel("En qué consiste la obra") });
      await form.getByRole("radio", { name: spot.label, exact: true }).check({ force: true });
      await form.getByRole("button", { name: "Registrar permiso" }).click();
      await expect(notification(page, `Permiso por obra registrado: ${spot.label}`)).toBeVisible();
      await expect(page.getByRole("article", { name: spot.label })).toContainText(`BBCC-12 · ${description}`);
      // * Cuenta como una reserva, pero sus días no se cancelan uno por uno.
      await expect(page.getByRole("heading", { name: `Reservas de ${unit.label}` })).toContainText(
        `(1 de ${config.parking.rules.maxActivePerUnit})`,
      );
      await expect(page.getByRole("button", { name: new RegExp(`^Cancelar ${spot.label}`) })).toHaveCount(0);

      const title = `${unit.label} · ${spot.label}`;
      const card = page.getByRole("article", { name: title });
      await actAs(page, { role: "concierge" });
      await page.goto("/estacionamientos/ocupacion");
      await expect(card).toContainText("BBCC-12");
      await expect(card.getByRole("button")).toHaveCount(0);

      await actAs(page, { role: "admin" });
      await page.goto("/notificaciones");
      await expect(
        page.getByRole("button", { name: new RegExp(`${unit.label} registró un permiso por obra`) }).first(),
      ).toBeVisible();
      await page.goto("/estacionamientos/ocupacion");
      await card.getByRole("button", { name: /^Opciones/ }).click();
      await card.getByRole("button", { name: "Extender" }).click();
      await card.getByRole("button", { name: "Extender permiso" }).click();
      await expect(notification(page, "Permiso extendido hasta")).toBeVisible();
      await card.getByRole("button", { name: /^Opciones/ }).click();
      await card.getByRole("button", { name: "Anular permiso" }).click();
      await card.getByLabel("Motivo").fill("Llega un evento");
      await card.locator("form").getByRole("button", { name: "Anular permiso" }).click();
      await expect(notification(page, `Permiso anulado: ${spot.label}`)).toBeVisible();
      await expect(card).toHaveCount(0);

      // * A la vivienda le llega el motivo; como no alcanzó a empezar, puede registrar otro.
      await actAs(page, { unitId: unit.id });
      await page.goto("/notificaciones");
      await expect(
        page.getByRole("button", { name: /Se anuló tu permiso por obra[\s\S]*Llega un evento/ }),
      ).toBeVisible();
      await page.goto("/estacionamientos");
      await expect(page.getByRole("heading", { name: "¿Tienes una obra en tu casa?" })).toBeVisible();
    },
  );
});
