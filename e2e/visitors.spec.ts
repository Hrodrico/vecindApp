import { expect, test, type Page } from "@playwright/test";
import { config, demo } from "./site";

/**
 * * Móvil y escritorio corren en paralelo contra el mismo almacenamiento en memoria: cada proyecto
 * * usa sus propias viviendas, su estacionamiento y nombres de visita con el nombre del proyecto.
 */
function fixtureFor(projectName: string) {
  const index = projectName === "mobile" ? 0 : 1;
  const spots = config.parking.spots.filter((spot) => !spot.accessible);
  return {
    unit: demo.units[30 + index],
    otherUnit: demo.units[40 + index],
    // * Distintos de los que usa app.spec.ts (los dos últimos).
    spot: spots[spots.length - 3 - index],
    visitor: projectName === "mobile" ? "Movil" : "Escritorio",
  };
}

async function useCookie(page: Page, name: string, value: string) {
  await page.context().addCookies([{ name, value, url: "http://localhost:3100" }]);
}

test.describe("visitas", () => {
  test.skip(!config.modules.visitors, "El condominio no tiene el registro de visitas.");

  test("conserjería registra un ingreso y luego su salida", async ({ page }, testInfo) => {
    const { unit, visitor } = fixtureFor(testInfo.project.name);
    await useCookie(page, "demo_role", "concierge");
    await page.goto("/");
    await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: config.labels.visitors }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/visitas$/);

    await page.getByLabel("Vivienda a la que va").selectOption({ label: unit.label });
    await page.getByLabel("Nombre").fill(visitor);
    await page.getByLabel("Apellido").fill("Prueba");
    await page.getByLabel("RUT").fill("12.345.678-5");
    await page.getByLabel("Afuera de la casa").check();
    await page.getByLabel("Patente").fill("abcd12");
    await page.getByRole("button", { name: "Registrar ingreso" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Ingreso registrado" })).toContainText(
      `${visitor} Prueba a ${unit.label}`,
    );

    const inside = page.getByRole("region", { name: /Dentro del condominio/ });
    await expect(inside).toContainText(`${visitor} Prueba · ${unit.label}`);
    await expect(inside).toContainText("ABCD12 · Afuera de la casa");
    await expect(inside).toContainText("RUT 12.345.678-5");

    await inside.getByRole("button", { name: `Registrar salida de ${visitor} Prueba` }).click();
    await expect(page.getByRole("status").filter({ hasText: "Salida registrada" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Salidas de hoy" })).toContainText(`${visitor} Prueba · ${unit.label}`);
  });

  test("un RUT inválido no se registra y no se pierde lo escrito", async ({ page }, testInfo) => {
    const { unit, visitor } = fixtureFor(testInfo.project.name);
    await useCookie(page, "demo_role", "concierge");
    await page.goto("/visitas");
    await page.getByLabel("Vivienda a la que va").selectOption({ label: unit.label });
    await page.getByLabel("Nombre").fill(`${visitor}Rut`);
    await page.getByLabel("Apellido").fill("Prueba");
    await page.getByLabel("RUT").fill("12.345.678-9");
    await page.getByLabel("Sin vehículo").check();
    await page.getByRole("button", { name: "Registrar ingreso" }).click();
    await expect(page.locator("form [role=alert]")).toContainText("El RUT no es válido");
    await expect(page.getByLabel("Nombre")).toHaveValue(`${visitor}Rut`);
  });

  test("cada vivienda ve solo sus visitas y sin el RUT", async ({ page }, testInfo) => {
    const { unit, otherUnit, visitor } = fixtureFor(testInfo.project.name);
    await useCookie(page, "demo_role", "concierge");
    await page.goto("/visitas");
    await page.getByLabel("Vivienda a la que va").selectOption({ label: unit.label });
    await page.getByLabel("Nombre").fill(`${visitor}Vecino`);
    await page.getByLabel("Apellido").fill("Prueba");
    await page.getByLabel("RUT").fill("11.111.111-1");
    await page.getByLabel("Sin vehículo").check();
    await page.getByRole("button", { name: "Registrar ingreso" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Ingreso registrado" })).toBeVisible();

    await useCookie(page, "demo_role", "resident");
    await useCookie(page, "demo_unit", unit.id);
    await page.goto("/visitas");
    const own = page.getByRole("region", { name: `Visitas a ${unit.label}` });
    await expect(own).toContainText(`${visitor}Vecino Prueba`);
    await expect(own).not.toContainText("RUT");
    await expect(page.getByRole("button", { name: /Registrar/ })).toHaveCount(0);

    await useCookie(page, "demo_unit", otherUnit.id);
    await page.goto("/visitas");
    await expect(page.getByRole("main")).not.toContainText(`${visitor}Vecino Prueba`);
  });
});

test.describe("conserjería cancela reservas", () => {
  test("cancela una reserva futura con advertencia y aviso al residente", async ({ page }, testInfo) => {
    const { unit, spot } = fixtureFor(testInfo.project.name);
    await useCookie(page, "demo_unit", unit.id);
    await page.goto("/estacionamientos");
    await page.getByLabel("Día").selectOption({ label: "Mañana" });
    const from = page.getByLabel("Desde");
    const startTime = await from.locator("option").first().getAttribute("value");
    if (!startTime) throw new Error("No hay horarios disponibles para mañana.");
    await from.selectOption(startTime);
    await page.getByLabel("Duración").selectOption({ label: "1 h" });
    await page.getByRole("radio", { name: spot.label, exact: true }).check({ force: true });
    await page.getByRole("button", { name: "Reservar" }).click();
    await expect(page.getByRole("status")).toContainText(`Reservado: ${spot.label}`);

    await useCookie(page, "demo_role", "concierge");
    await page.goto("/estacionamientos/ocupacion");
    const item = page.getByRole("listitem").filter({ hasText: `${spot.label} · ${unit.label}` });
    await item.getByLabel(`Cancelar la reserva del ${spot.label} de ${unit.label}`).click();
    await expect(item).toContainText("le avisaremos por correo");
    await item.getByLabel(/Motivo/).fill("La visita avisó que no viene");
    await item.getByRole("button", { name: "Cancelar reserva y avisar" }).click();

    // * En el modo demo no se envían correos: el aviso lo dice para que conserjería avise por otro medio.
    await expect(page.getByRole("status").filter({ hasText: "Cancelada la reserva" })).toContainText(
      "En el modo demo no se envían correos",
    );
    await expect(page.getByRole("listitem").filter({ hasText: `${spot.label} · ${unit.label}` })).toHaveCount(0);
  });

  test("el vecino no puede cancelar reservas de otros desde la ocupación", async ({ page }) => {
    await useCookie(page, "demo_role", "resident");
    await page.goto("/estacionamientos/ocupacion");
    await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
  });
});
