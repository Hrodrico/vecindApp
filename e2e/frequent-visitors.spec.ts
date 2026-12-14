import { expect, test, type Page } from "@playwright/test";
import { CRITICAL } from "./env";
import { actAs } from "./session";
import { config, demo, notification } from "./site";

/**
 * * Móvil y escritorio corren en paralelo contra el mismo almacenamiento en memoria: cada proyecto usa su
 * * vivienda, su RUT y un nombre con el nombre del proyecto (distintos de los de visitors.spec.ts).
 * ! El RUT no puede repetirse en otro spec ni en demo.ts: al salir del campo, el formulario completa los datos
 * ! del último ingreso con ese RUT y el test dependería de quién llegó primero.
 */
function fixtureFor(projectName: string) {
  const mobile = projectName === "mobile";
  return {
    unit: demo.units[mobile ? 35 : 36],
    name: mobile ? "Movil" : "Escritorio",
    rut: mobile ? "44.444.444-4" : "55.555.555-5",
  };
}

async function chooseUnit(page: Page, label: string) {
  await page.getByRole("combobox", { name: "Vivienda a la que va" }).fill(label.replace(/\D/g, ""));
  await page.getByRole("listbox").getByRole("option", { name: label, exact: true }).click();
}

test.describe("visitas frecuentes", () => {
  test.skip(
    !config.modules.visitors || !config.features.visitorsFrequent,
    "El condominio no tiene visitas frecuentes.",
  );

  test(
    "la vivienda pide una visita frecuente, la administración la aprueba y conserjería no la anuncia",
    { tag: CRITICAL },
    async ({ page }, testInfo) => {
      const { unit, name, rut } = fixtureFor(testInfo.project.name);
      const fullName = `${name} Frecuente`;

      // * La vivienda la pide: queda pendiente.
      await actAs(page, { unitId: unit.id });
      await page.goto("/visitas");
      await page.getByRole("link", { name: /Visitas frecuentes/ }).click();
      await expect(page).toHaveURL(/\/visitas\/frecuentes$/);
      // * Agregar es ocasional: parte cerrado y se abre con "+ Agregar visita frecuente".
      await page.getByRole("heading", { name: "Agregar visita frecuente" }).click();
      await page.getByLabel("Nombre", { exact: true }).fill(name);
      await page.getByLabel("Apellido", { exact: true }).fill("Frecuente");
      await page.getByLabel("RUT", { exact: true }).fill(rut);
      await page.getByLabel(/Relación/).selectOption({ label: "Familiar" });
      await page.getByRole("button", { name: "Pedir visita frecuente" }).click();
      await expect(notification(page, `${fullName} quedó pendiente de aprobación`)).toBeVisible();
      await expect(page.getByRole("article", { name: fullName })).toContainText("Por aprobar");

      // * La administración la aprueba desde su bandeja.
      await actAs(page, { role: "admin" });
      await page.goto("/administracion/visitas-frecuentes");
      const card = page.getByRole("article", { name: fullName });
      await expect(card).toContainText(unit.label);
      await card.getByRole("button", { name: `Opciones de ${fullName}` }).click();
      await page.getByRole("button", { name: "Aprobar o rechazar" }).click();
      await page.getByRole("button", { name: "Aprobar", exact: true }).click();
      await expect(notification(page, `${fullName} aprobada`)).toBeVisible();

      // * Conserjería la reconoce al escribir su RUT y el ingreso queda marcado como frecuente.
      await actAs(page, { role: "concierge" });
      await page.goto("/visitas");
      await chooseUnit(page, unit.label);
      const rutField = page.getByLabel("RUT", { exact: true });
      await rutField.fill(rut);
      await rutField.blur();
      await expect(page.getByText(`Visita frecuente de ${unit.label}`)).toContainText("entra sin anunciarse");
      await page.getByLabel("Nombre", { exact: true }).fill(name);
      await page.getByLabel("Apellido", { exact: true }).fill("Frecuente");
      await page.getByLabel("Sin vehículo").check();
      await page.getByRole("button", { name: "Registrar ingreso" }).click();
      await expect(notification(page, "Ingreso registrado")).toContainText("(visita frecuente)");

      const inside = page.getByRole("region", { name: /Dentro del condominio/ });
      const row = inside.getByRole("listitem").filter({ hasText: `${fullName} · ${unit.label}` });
      await expect(row).toContainText("Frecuente");
      await row.getByRole("button", { name: `Registrar salida de ${fullName}` }).click();
      await expect(notification(page, "Salida registrada")).toBeVisible();

      // * A la vivienda le llega el aviso de que entró, sin que la conserjería la llame.
      await actAs(page, { unitId: unit.id });
      await page.goto("/notificaciones");
      await page.getByRole("button", { name: new RegExp(`Llegó ${fullName}`) }).click();
      await expect(page).toHaveURL(/\/visitas$/);
    },
  );

  test("conserjería ve el libro de visitas frecuentes pero no lo cambia", async ({ page }) => {
    await actAs(page, { role: "concierge" });
    await page.goto("/visitas/frecuentes");
    await expect(page.getByRole("heading", { name: "Libro de visitas frecuentes" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Opciones de/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Agregar al libro" })).toHaveCount(0);
  });
});
