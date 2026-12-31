import { expect, test, type Page } from "@playwright/test";
import { CRITICAL } from "./env";
import { actAs } from "./session";
import { config, demo, notification, openSections } from "./site";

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

/** Escribe el número de la vivienda (el atajo de conserjería) y la elige en la lista. */
async function chooseUnit(page: Page, label: string) {
  await page.getByRole("combobox", { name: "Vivienda a la que va" }).fill(label.replace(/\D/g, ""));
  await page.getByRole("listbox").getByRole("option", { name: label, exact: true }).click();
}

test.describe("visitas", () => {
  test.skip(!config.modules.visitors, "El condominio no tiene el registro de visitas.");

  test("conserjería registra un ingreso y luego su salida", { tag: CRITICAL }, async ({ page }, testInfo) => {
    const { unit, visitor } = fixtureFor(testInfo.project.name);
    await actAs(page, { role: "concierge" });
    // * Directo a Visitas: con el conserje de turno encendido (otro test lo enciende), el inicio lleva al turno.
    await page.goto("/visitas");

    await chooseUnit(page, unit.label);
    await page.getByLabel("Nombre", { exact: true }).fill(visitor);
    await page.getByLabel("Apellido", { exact: true }).fill("Prueba");
    await page.getByLabel("RUT", { exact: true }).fill("12.345.678-5");
    await page.getByLabel("Afuera de la casa").check();
    await page.getByLabel("Patente", { exact: true }).fill("abcd12");
    await page.getByRole("button", { name: "Registrar ingreso" }).click();
    await expect(notification(page, "Ingreso registrado")).toContainText(`${visitor} Prueba a ${unit.label}`);

    const inside = page.getByRole("region", { name: /Dentro del condominio/ });
    await expect(inside).toContainText(`${visitor} Prueba · ${unit.label}`);
    await expect(inside).toContainText("ABCD-12 · Afuera de la casa");
    await expect(inside).toContainText("RUT 12.345.678-5");

    await inside.getByRole("button", { name: `Registrar salida de ${visitor} Prueba` }).click();
    await expect(notification(page, "Salida registrada")).toBeVisible();
    await expect(page.getByRole("region", { name: "Salidas de hoy" })).toContainText(
      `${visitor} Prueba · ${unit.label}`,
    );
  });

  test("conserjería registra una visita extranjera con su pasaporte", { tag: CRITICAL }, async ({ page }, testInfo) => {
    const { otherUnit, visitor } = fixtureFor(testInfo.project.name);
    const name = `${visitor} Extranjera`;
    await actAs(page, { role: "concierge" });
    await page.goto("/visitas");

    await chooseUnit(page, otherUnit.label);
    await page.getByLabel("Nombre", { exact: true }).fill(name);
    await page.getByLabel("Apellido", { exact: true }).fill("Pasaporte");
    await page.getByLabel("Es extranjero (sin RUT chileno)").check();
    await page.getByLabel("Pasaporte o documento").fill("aab 123456");
    await page.getByLabel("Sin vehículo").check();
    await page.getByRole("button", { name: "Registrar ingreso" }).click();
    await expect(notification(page, "Ingreso registrado")).toContainText(`${name} Pasaporte a ${otherUnit.label}`);

    const inside = page.getByRole("region", { name: /Dentro del condominio/ });
    await expect(inside).toContainText("Documento AAB123456");
    await inside.getByRole("button", { name: `Registrar salida de ${name} Pasaporte` }).click();
    await expect(notification(page, "Salida registrada")).toBeVisible();
  });

  test("conserjería registra un repartidor sin identificar cuando hay apuro", async ({ page }, testInfo) => {
    const { otherUnit, visitor } = fixtureFor(testInfo.project.name);
    const description = `Rappi ${visitor}, bicicleta roja`;
    await actAs(page, { role: "concierge" });
    await page.goto("/visitas");

    await chooseUnit(page, otherUnit.label);
    await page.getByRole("radio", { name: "Repartidor" }).check();
    await page.getByLabel(/Registrar sin identificar/).check();
    await expect(page.getByText(/no se podrá saber quién entró/)).toBeVisible();
    await expect(page.getByLabel("Nombre", { exact: true })).toBeHidden();
    await page.getByLabel("Sin vehículo").check();
    await page.getByLabel(/Cómo reconocerlo/).fill(description);
    await page.getByRole("button", { name: "Registrar ingreso" }).click();
    await expect(notification(page, "Ingreso registrado")).toContainText(`${description} a ${otherUnit.label}`);

    const inside = page.getByRole("region", { name: /Dentro del condominio/ });
    const item = inside.getByRole("listitem").filter({ hasText: description });
    await expect(item).toContainText("Sin identificar");
    await item.getByRole("button", { name: `Registrar salida de ${description}` }).click();
    await expect(notification(page, "Salida registrada")).toBeVisible();
  });

  test("valida el RUT y la patente al salir del campo, en rojo, y no registra con errores", async ({
    page,
  }, testInfo) => {
    const { unit, visitor } = fixtureFor(testInfo.project.name);
    await actAs(page, { role: "concierge" });
    await page.goto("/visitas");
    await chooseUnit(page, unit.label);
    await page.getByLabel("Nombre", { exact: true }).fill(`${visitor}Rut`);
    await page.getByLabel("Apellido", { exact: true }).fill("Prueba");
    const rut = page.getByLabel("RUT", { exact: true });
    await rut.fill("12.345.678-9");
    await rut.blur();
    await expect(rut).toHaveAttribute("aria-invalid", "true");
    await expect(rut).toHaveAccessibleDescription(/El RUT no es válido/);

    const plate = page.getByLabel("Patente", { exact: true });
    await plate.fill("123ABC");
    await plate.blur();
    await expect(plate).toHaveAttribute("aria-invalid", "true");

    await page.getByRole("button", { name: "Registrar ingreso" }).click();
    await expect(notification(page, "Ingreso registrado")).toHaveCount(0);
    await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue(`${visitor}Rut`);

    await rut.fill("12345678-5");
    await expect(rut).not.toHaveAttribute("aria-invalid");
  });

  test("cada vivienda ve solo sus visitas y sin el RUT", async ({ page }, testInfo) => {
    const { unit, otherUnit, visitor } = fixtureFor(testInfo.project.name);
    await actAs(page, { role: "concierge" });
    await page.goto("/visitas");
    await chooseUnit(page, unit.label);
    await page.getByLabel("Nombre", { exact: true }).fill(`${visitor}Vecino`);
    await page.getByLabel("Apellido", { exact: true }).fill("Prueba");
    await page.getByLabel("RUT", { exact: true }).fill("11.111.111-1");
    await page.getByLabel("Sin vehículo").check();
    await page.getByRole("button", { name: "Registrar ingreso" }).click();
    await expect(notification(page, "Ingreso registrado")).toBeVisible();

    await actAs(page, { role: "resident", unitId: unit.id });
    await page.goto("/visitas");
    const own = page.getByRole("region", { name: `Visitas a ${unit.label}` });
    await expect(own).toContainText(`${visitor}Vecino Prueba`);
    await expect(own).not.toContainText("RUT");
    await expect(page.getByRole("button", { name: /Registrar/ })).toHaveCount(0);

    await actAs(page, { unitId: otherUnit.id });
    await page.goto("/visitas");
    await expect(page.getByRole("main")).not.toContainText(`${visitor}Vecino Prueba`);
  });
});

test.describe("conserjería cancela reservas", () => {
  test("cancela una reserva futura con advertencia y aviso al residente", async ({ page }, testInfo) => {
    const { unit, spot } = fixtureFor(testInfo.project.name);
    await actAs(page, { unitId: unit.id });
    await page.goto("/estacionamientos");
    await page.getByLabel("Día", { exact: true }).selectOption({ label: "Mañana" });
    const from = page.getByLabel("Desde");
    const startTime = await from.locator("option").first().getAttribute("value");
    if (!startTime) throw new Error("No hay horarios disponibles para mañana.");
    await from.selectOption(startTime);
    await page.getByLabel("Duración").selectOption({ label: "1 h" });
    await page.getByRole("checkbox", { name: spot.label, exact: true }).check({ force: true });
    await page.getByRole("button", { name: "Reservar" }).click();
    await expect(notification(page, `Reservado: ${spot.label}`)).toBeVisible();

    await actAs(page, { role: "concierge" });
    await page.goto("/estacionamientos/ocupacion");
    const item = page.getByRole("listitem").filter({ hasText: `${spot.label} · ${unit.label}` });
    await item.getByLabel(`Cancelar la reserva del ${spot.label} de ${unit.label}`).click();
    await expect(item).toContainText("le avisaremos en la app");
    await item.getByLabel(/Motivo/).fill("La visita avisó que no viene");
    await item.getByRole("button", { name: "Cancelar reserva y avisar" }).click();

    // * En el modo demo no se envían correos: el aviso llega solo a la campana de quien reservó.
    await expect(notification(page, "Cancelada la reserva")).toContainText("en la app");
    await expect(page.getByRole("listitem").filter({ hasText: `${spot.label} · ${unit.label}` })).toHaveCount(0);
  });

  test("el vecino no puede cancelar reservas de otros desde la ocupación", async ({ page }) => {
    await actAs(page, { role: "resident" });
    await page.goto("/estacionamientos/ocupacion");
    await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
  });
});

test.describe("visitas: mejoras", () => {
  test.skip(!config.modules.visitors, "El condominio no tiene el registro de visitas.");

  test("una visita sin reserva ocupa el estacionamiento hasta que sale", async ({ page }, testInfo) => {
    const { otherUnit, visitor } = fixtureFor(testInfo.project.name);
    const spots = config.parking.spots.filter((spot) => !spot.accessible);
    // * Distinto de los que usan las otras pruebas.
    const spot = spots[spots.length - 5 - (testInfo.project.name === "mobile" ? 0 : 1)];
    await actAs(page, { role: "concierge" });
    await page.goto("/visitas");
    await chooseUnit(page, otherUnit.label);
    await page.getByLabel("Nombre", { exact: true }).fill(`${visitor}Auto`);
    await page.getByLabel("Apellido", { exact: true }).fill("Prueba");
    await page.getByLabel("RUT", { exact: true }).fill("11.111.111-1");
    await page.getByLabel("Patente", { exact: true }).fill("BBCC12");
    const spotField = page.getByLabel("Estacionamiento que ocupa");
    // * La caseta ve cuáles son para personas con discapacidad.
    const accessible = config.parking.spots.filter((item) => item.accessible);
    await expect(spotField.locator("option", { hasText: "· personas con discapacidad" })).toHaveCount(
      accessible.length,
    );
    await spotField.selectOption({ label: `${spot.label} · libre` });
    await page.getByRole("button", { name: "Registrar ingreso" }).click();
    await expect(notification(page, "Ingreso registrado")).toContainText(`Ocupa el ${spot.label} hasta las`);

    // * En la ocupación aparece ocupado por esa vivienda.
    await page.goto("/estacionamientos/ocupacion");
    await expect(page.getByRole("listitem").filter({ hasText: `${spot.label} · ${otherUnit.label}` })).toContainText(
      "En curso",
    );

    // * Conserjería ve el plazo y lo extiende con una nota (ej: quién lo autorizó).
    await page.goto("/visitas");
    const item = page.getByRole("listitem").filter({ hasText: `${visitor}Auto Prueba` });
    await expect(item).toContainText("Plazo hasta las");
    await item.getByText("Extender plazo").click();
    await item.getByLabel("Nota").fill("Autoriza la administración");
    await item.getByRole("button", { name: "Extender", exact: true }).click();
    await expect(notification(page, "Plazo extendido hasta las")).toBeVisible();
    await expect(item).toContainText("Nota: Autoriza la administración");

    // * El vecino de esa vivienda también ve el plazo de su visita (sin las notas de conserjería).
    await actAs(page, { role: "resident", unitId: otherUnit.id });
    await page.goto("/visitas");
    const own = page.getByRole("listitem").filter({ hasText: `${visitor}Auto Prueba` });
    await expect(own).toContainText("Plazo hasta las");
    await expect(own).not.toContainText("Autoriza la administración");

    // * Al registrar la salida se libera.
    await actAs(page, { role: "concierge" });
    await page.goto("/visitas");
    await page.getByRole("button", { name: `Registrar salida de ${visitor}Auto Prueba` }).click();
    await expect(notification(page, "quedó libre")).toBeVisible();
    await page.goto("/estacionamientos/ocupacion");
    await expect(page.getByRole("listitem").filter({ hasText: `${spot.label} · ${otherUnit.label}` })).toContainText(
      "Terminada",
    );
  });

  test("busca en el historial y completa los datos de una visita frecuente", async ({ page }, testInfo) => {
    const { unit, visitor } = fixtureFor(testInfo.project.name);
    const rut = testInfo.project.name === "mobile" ? "22.222.222-2" : "33.333.333-3";
    await actAs(page, { role: "concierge" });
    await page.goto("/visitas");
    await chooseUnit(page, unit.label);
    await page.getByLabel("Nombre", { exact: true }).fill(`${visitor}Frecuente`);
    await page.getByLabel("Apellido", { exact: true }).fill("Soto");
    await page.getByLabel("RUT", { exact: true }).fill(rut);
    await page.getByLabel("Sin vehículo").check();
    await page.getByRole("button", { name: "Registrar ingreso" }).click();
    await expect(notification(page, "Ingreso registrado")).toBeVisible();

    // * Vuelve otro día: con su RUT se completan sus datos y la vivienda a la que fue.
    await page.getByLabel("RUT", { exact: true }).fill(rut.replace(/\./g, ""));
    await page.getByLabel("RUT", { exact: true }).blur();
    await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue(`${visitor}Frecuente`);
    await expect(page.getByRole("combobox", { name: "Vivienda a la que va" })).toHaveValue(unit.label);
    await expect(page.getByText(/Visita conocida/)).toContainText(unit.label);

    await page.getByRole("link", { name: "Historial de visitas" }).click();
    await expect(page).toHaveURL(/\/visitas\/historial$/);
    await page.getByRole("searchbox", { name: "Qué buscas", exact: true }).fill(`${visitor.toLowerCase()}frecuente`);
    await page.getByRole("button", { name: "Buscar", exact: true }).click();
    await expect(page.getByRole("region", { name: /visita/ })).toContainText(
      `${visitor}Frecuente Soto · ${unit.label}`,
    );
  });

  test("escanear documento se ofrece si está encendido en Administración", async ({ page }) => {
    test.skip(!config.features.visitorsIdScan, "El condominio no tiene el escaneo de cédula.");
    await actAs(page, { role: "concierge" });
    await page.goto("/visitas");
    await expect(page.getByRole("button", { name: /^Escanear (QR o )?documento$/ })).toBeVisible();

    await actAs(page, { role: "admin" });
    await page.goto("/administracion");
    await openSections(page, config.labels.visitors);
    await expect(page.getByRole("switch", { name: "Escanear documento" })).toHaveAttribute("aria-checked", "true");
  });

  test("un vecino no entra al historial", async ({ page }) => {
    await actAs(page, { role: "resident" });
    await page.goto("/visitas/historial");
    await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
  });
});
