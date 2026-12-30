import { expect, test } from "@playwright/test";
import { CRITICAL } from "./env";
import { actAs } from "./session";
import { config, demo, newPlateField, notification, openNavigation } from "./site";

/**
 * * Cada proyecto (móvil y escritorio) usa sus propias viviendas, patente y persona: corren en paralelo
 * * contra el mismo almacenamiento. Viviendas con patente demo (las primeras 20 tienen una).
 */
function fixtureFor(projectName: string) {
  const index = projectName === "mobile" ? 0 : 1;
  const unit = demo.units[10 + index];
  return {
    unit,
    neighbor: demo.residents.find((resident) => resident.unitId === unit.id),
    plate: demo.vehicles?.find((vehicle) => vehicle.unitId === unit.id)?.plate,
    target: demo.units[15 + index],
    tag: projectName === "mobile" ? "Movil" : "Escritorio",
    newPlate: projectName === "mobile" ? "ZZMV10" : "ZZES10",
    tenantPlate: projectName === "mobile" ? "ZZMV11" : "ZZES11",
  };
}

const withDash = (plate: string) => `${plate.slice(0, 4)}-${plate.slice(4)}`;

test.describe("vecinos", () => {
  test(
    "administración agrega una patente y una persona, muda a un vecino y da de baja",
    { tag: CRITICAL },
    async ({ page }, testInfo) => {
      const { unit, neighbor, plate, target, tag, newPlate, tenantPlate } = fixtureFor(testInfo.project.name);
      if (!neighbor || !plate) throw new Error("demo.ts no tiene vecino o patente en la vivienda del test.");
      const newcomer = `Nuevo ${tag}`;

      await actAs(page, { role: "admin" });
      await page.goto("/administracion");
      await page.getByRole("link", { name: /Personas, viviendas y patentes/ }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Vecinos" })).toBeVisible();

      // * Las arrendadas se marcan y se pueden filtrar.
      const homes = page.getByRole("list", { name: "Viviendas" });
      await page.getByLabel(/^Solo arrendadas/).check();
      await expect(homes.getByText("Arrendada").first()).toBeVisible();
      await page.getByLabel(/^Solo arrendadas/).uncheck();
      await page.getByLabel("Buscar por casa, nombre, correo o patente").fill(withDash(plate));
      await expect(homes.getByRole("heading", { level: 2 })).toHaveText([unit.label]);
      await page.getByRole("link", { name: `Editar ${unit.label}` }).click();
      await expect(page.getByRole("heading", { level: 1, name: unit.label })).toBeVisible();

      // * Se formatea al escribir; una incompleta se avisa y una válida queda en la vivienda.
      const plateField = await newPlateField(page);
      await plateField.fill("ab12");
      await expect(plateField).toHaveValue("AB-12");
      await page.getByRole("button", { name: "Agregar patente" }).click();
      await expect(page.getByText(/La patente no es válida/)).toBeVisible();
      await plateField.fill(withDash(newPlate));
      await page.getByRole("button", { name: "Agregar patente" }).click();
      await expect(page.getByRole("list", { name: `Patentes de ${unit.label}` })).toContainText(withDash(newPlate));
      await expect(notification(page, `Patente ${withDash(newPlate)} agregada.`)).toBeVisible();

      // * Mudanza (ej: de la Casa 77 a la 14): los vehículos se van con el titular, sin elegirlos.
      const card = page.getByRole("article", { name: neighbor.name });
      await card.getByRole("button", { name: `Opciones de ${neighbor.name}` }).click();
      await card.getByRole("button", { name: "Cambiar de vivienda" }).click();
      await card.getByLabel("Nueva vivienda", { exact: true }).selectOption({ label: target.label });
      await expect(card.getByText(/^Se lleva los vehículos/)).toBeVisible();
      await card.getByRole("button", { name: "Cambiar de vivienda" }).click();
      await expect(page.getByRole("article", { name: neighbor.name })).toHaveCount(0);
      await expect(page.getByText("Sin patentes registradas.")).toBeVisible();

      // * Llega un arrendatario: la casa pasa a ser arrendada.
      const add = page.getByRole("region", { name: "Agregar persona" });
      // * Sin nadie en la casa, el formulario ya está abierto.
      await add.getByLabel("Nombre completo").fill(newcomer);
      await add.getByLabel(/^Correo/).fill(`nuevo-${tag.toLowerCase()}@demo.invalid`);
      await add.getByLabel("Relación con la vivienda").selectOption({ label: "Arrendatario" });
      await add.getByRole("button", { name: "Agregar persona" }).click();
      await expect(notification(page, `${newcomer} quedó en ${unit.label}.`)).toBeVisible();
      await expect(page.getByRole("article", { name: newcomer })).toBeVisible();
      await expect(page.getByRole("banner").or(page.getByRole("main")).getByText("Arrendada").first()).toBeVisible();

      // * El arrendatario se va: sale también su vehículo, y la persona aparece para reactivarla.
      await (await newPlateField(page)).fill(withDash(tenantPlate));
      await page.getByRole("button", { name: "Agregar patente" }).click();
      await expect(page.getByRole("list", { name: `Patentes de ${unit.label}` })).toContainText(withDash(tenantPlate));
      const newcomerCard = page.getByRole("article", { name: newcomer });
      await newcomerCard.getByRole("button", { name: `Opciones de ${newcomer}` }).click();
      await newcomerCard.getByRole("button", { name: "Dar de baja" }).click();
      await expect(newcomerCard.getByText(/También salen de la casa 1 vehículo\./)).toBeVisible();
      await newcomerCard.getByRole("button", { name: "Sí, dar de baja" }).click();
      await expect(page.getByRole("article", { name: newcomer })).toHaveCount(0);
      await expect(page.getByText("Sin patentes registradas.")).toBeVisible();
      // * Vacía, sigue arrendada hasta que la administración diga lo contrario.
      const rental = page.getByRole("region", { name: "Arriendo" });
      await expect(rental).toContainText("sin arrendatario por ahora");
      await rental.getByRole("button", { name: "Ya no se arrienda" }).click();
      await rental.getByRole("button", { name: "Sí, ya no se arrienda" }).click();
      await expect(rental).toContainText("Sin arrendar");

      await page.getByRole("link", { name: "Volver a Vecinos" }).click();
      await page.getByLabel("Buscar por casa, nombre, correo o patente").fill(target.label);
      await expect(homes.getByRole("list", { name: `Personas de ${target.label}` })).toContainText(neighbor.name);
      await page.getByLabel("Buscar por casa, nombre, correo o patente").fill(withDash(plate));
      await expect(homes.getByRole("heading", { level: 2 })).toHaveText([target.label]);
      await page.getByRole("button", { name: `Reactivar a ${newcomer}` }).click();
      await expect(page.getByRole("button", { name: `Reactivar a ${newcomer}` })).toHaveCount(0);
    },
  );

  test("el dueño que arrienda su casa ve lo de la comunidad, sin nada de la casa ni participar", async ({
    page,
  }, testInfo) => {
    // * Viviendas con dueño que no usan los otros tests de este archivo.
    const own = demo.residents.filter((r) => r.role === "resident" && r.unitId && (r.relation ?? "owner") === "owner");
    const neighbor = own.filter((r) => demo.units.findIndex((u) => u.id === r.unitId) >= 40)[
      testInfo.project.name === "mobile" ? 0 : 1
    ];
    if (!neighbor?.unitId) throw new Error("demo.ts no tiene un dueño para el test.");
    const { unitId } = neighbor;
    const rental = page.getByRole("region", { name: "Arriendo" });
    const notice = page.getByText("Tu casa está arrendada.");

    await actAs(page, { role: "admin" });
    await page.goto(`/administracion/vecinos/${unitId}`);
    await rental.getByRole("button", { name: "Marcar como arrendada" }).click();
    await rental.getByRole("button", { name: /^Sí/ }).click();
    await expect(rental).toContainText("sin arrendatario por ahora");

    await actAs(page, { unitId });
    await page.goto("/");
    await expect(notice).toBeVisible();
    await expect(page.getByRole("link", { name: /Vi una mascota suelta/ })).toHaveCount(0);
    await openNavigation(page);
    const menu = page.getByRole("navigation", { name: "Principal" }).filter({ visible: true });
    await expect(menu.getByRole("link", { name: config.labels.wall }).first()).toBeVisible();
    for (const key of ["parking", "visitors", "parcels", "pets", "maintenance"] as const)
      await expect(menu.getByRole("link", { name: config.labels[key] })).toHaveCount(0);
    await page.goto("/estacionamientos");
    await expect(page.getByRole("button", { name: /^Reservar/ })).toHaveCount(0);
    await expect(page.getByRole("main").getByText("Tu casa está arrendada: esto lo ve")).toBeVisible();
    await page.goto("/muro");
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: /me gusta/i })).toHaveCount(0);

    // * Vuelve a vivir ahí: recupera todo.
    await actAs(page, { role: "admin" });
    await page.goto(`/administracion/vecinos/${unitId}`);
    await rental.getByRole("button", { name: "Ya no se arrienda" }).click();
    await rental.getByRole("button", { name: "Sí, ya no se arrienda" }).click();
    await expect(rental).toContainText("Sin arrendar");
    await actAs(page, { unitId });
    await page.goto("/");
    await expect(page.getByRole("link", { name: /Vi una mascota suelta/ })).toBeVisible();
    await expect(notice).toHaveCount(0);
  });

  test("el super administrador bloquea a un vecino: pierde la gestión, ve el aviso y nadie más lo sabe", async ({
    page,
  }, testInfo) => {
    // * Viviendas que no usa el otro test de este archivo (ese muda a su vecino).
    const unit = demo.units[22 + (testInfo.project.name === "mobile" ? 0 : 1)];
    const neighbor = demo.residents.find((resident) => resident.unitId === unit.id);
    if (!neighbor) throw new Error("demo.ts no tiene vecino en la vivienda del test.");
    const card = page.getByRole("article", { name: neighbor.name });

    await actAs(page, { role: "superadmin" });
    await page.goto(`/administracion/vecinos/${unit.id}`);
    await card.getByRole("button", { name: `Opciones de ${neighbor.name}` }).click();
    await card.getByRole("button", { name: "Bloquear" }).click();
    await card.getByRole("button", { name: "Sí, bloquear" }).click();
    await expect(notification(page, `${neighbor.name} quedó bloqueado.`)).toBeVisible();
    await expect(card.getByText("Bloqueado")).toBeVisible();

    // * En el listado, junto a su nombre; y la casa, porque es la única persona que vive en ella.
    await page.goto("/administracion/vecinos");
    await page.getByLabel("Buscar por casa, nombre, correo o patente").fill(neighbor.name);
    const people = page.getByRole("list", { name: `Personas de ${unit.label}` });
    await expect(people.getByText("Bloqueado")).toBeVisible();
    await expect(page.getByRole("list", { name: "Viviendas" }).getByText("Bloqueada")).toBeVisible();

    // * Aunque sea del comité, entra como vecino sin voz y sabe por qué.
    await actAs(page, { role: "committee", unitId: unit.id });
    await page.goto("/");
    await expect(page.getByText("Tu cuenta tiene acceso limitado.")).toBeVisible();
    await page.goto("/administracion/vecinos");
    await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();

    // * La administración no ve la marca ni la opción.
    await actAs(page, { role: "admin" });
    await page.goto(`/administracion/vecinos/${unit.id}`);
    await expect(card).toBeVisible();
    await expect(card.getByText("Bloqueado")).toHaveCount(0);
    await card.getByRole("button", { name: `Opciones de ${neighbor.name}` }).click();
    await expect(card.getByRole("button", { name: "Bloquear" })).toHaveCount(0);

    // * El super administrador lo desbloquea y vuelve todo.
    await actAs(page, { role: "superadmin" });
    await page.goto(`/administracion/vecinos/${unit.id}`);
    await card.getByRole("button", { name: `Opciones de ${neighbor.name}` }).click();
    await card.getByRole("button", { name: "Desbloquear" }).click();
    await card.getByRole("button", { name: "Sí, desbloquear" }).click();
    await expect(notification(page, `${neighbor.name} ya no está bloqueado.`)).toBeVisible();
    await actAs(page, { role: "committee", unitId: unit.id });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: /^Hola/ })).toBeVisible();
    await expect(page.getByText("Tu cuenta tiene acceso limitado.")).toHaveCount(0);
  });

  test("un vecino no entra a la mantención de vecinos", async ({ page }) => {
    await actAs(page, { role: "resident" });
    await page.goto("/administracion/vecinos");
    await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
  });

  test("administración marca una casa como exterior y la vuelve a interior", async ({ page }, testInfo) => {
    // * Viviendas propias de este test (sin mascotas ni otros tests): la casa parte interior.
    const unit = demo.units[12 + (testInfo.project.name === "mobile" ? 0 : 1)];
    await actAs(page, { role: "admin" });
    await page.goto(`/administracion/vecinos/${unit.id}`);
    const location = page.getByRole("region", { name: "Ubicación" });
    await expect(location).toContainText("Interior: da al pasaje del condominio.");

    await location.getByRole("button", { name: "Marcar como exterior" }).click();
    await expect(notification(page, `${unit.label} marcada como exterior`)).toBeVisible();
    await expect(location).toContainText("Exterior: da a la calle.");

    await location.getByRole("button", { name: "Marcar como interior" }).click();
    await expect(notification(page, `${unit.label} marcada como interior`)).toBeVisible();
    await expect(location).toContainText("Interior: da al pasaje del condominio.");
  });
});
