import { expect, test } from "@playwright/test";
import { activeNotices } from "../src/lib/parking";
import { CRITICAL } from "./env";
import { actAs } from "./session";
import { config, demo, goToSection, openNavigation, openSections, notification } from "./site";

/**
 * * Cada proyecto (móvil y escritorio) usa su propia vivienda y estacionamiento: corren en
 * * paralelo contra el mismo servidor y su almacenamiento en memoria.
 */
function fixtureFor(projectName: string) {
  const index = projectName === "mobile" ? 1 : 2;
  const spots = config.parking.spots.filter((spot) => !spot.accessible);
  // * Desde la Casa 5: las primeras tienen perfiles propios en demo.ts (comité, encargado de eventos).
  return { unit: demo.units[index + 3], spot: spots[spots.length - index] };
}

test.describe("app de vecinos", () => {
  test("el inicio saluda con la vivienda y lleva a estacionamientos", async ({ page }, testInfo) => {
    const { unit } = fixtureFor(testInfo.project.name);
    await actAs(page, { unitId: unit.id });
    await page.goto("/");
    await expect(page.getByRole("main").getByText(unit.label, { exact: true })).toBeVisible();

    await goToSection(page, config.labels.parking);
    await expect(page).toHaveURL(/\/estacionamientos$/);
    await expect(page.getByRole("heading", { level: 1, name: config.labels.parking })).toBeVisible();
  });

  test("reserva un estacionamiento y luego la cancela", { tag: CRITICAL }, async ({ page }, testInfo) => {
    const { unit, spot } = fixtureFor(testInfo.project.name);
    await actAs(page, { unitId: unit.id });
    await page.goto("/estacionamientos");

    /**
     * * Mañana a la primera hora ofrecida, por 1 hora: siempre en el futuro y dentro de la ventana,
     * * aunque la anticipación sea de solo 1 día (una hora fija queda fuera según cuándo corra el test).
     */
    await page.getByLabel("Día", { exact: true }).selectOption({ label: "Mañana" });
    const from = page.getByLabel("Desde");
    const startTime = await from.locator("option").first().getAttribute("value");
    if (!startTime) throw new Error("No hay horarios disponibles para mañana.");
    await from.selectOption(startTime);
    await page.getByLabel("Duración").selectOption({ label: "1 h" });
    await page.getByRole("checkbox", { name: spot.label, exact: true }).check({ force: true });
    await page.getByRole("button", { name: "Reservar" }).click();

    await expect(notification(page, `Reservado: ${spot.label}`)).toBeVisible();
    const cancel = page.getByRole("button", { name: new RegExp(`^Cancelar ${spot.label}, Mañana, ${startTime}`) });
    await expect(cancel).toBeVisible();
    // * La vista y el foco van a la reserva nueva: se nota que quedó guardada.
    await expect(page.getByRole("listitem").filter({ has: cancel })).toBeFocused();

    // * Privacidad: otro vecino no ve la grilla "Ahora" ni la casa o el nombre de quien reservó.
    const neighbor = demo.units[20 + demo.units.indexOf(unit)];
    const reserver = demo.residents.find((resident) => resident.unitId === unit.id);
    await actAs(page, { unitId: neighbor.id });
    await page.goto("/estacionamientos");
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { name: "Reservar" })).toBeVisible();
    await expect(main.getByRole("heading", { name: "Ahora" })).toHaveCount(0);
    await expect(main).not.toContainText(new RegExp(`\\b${unit.label}\\b`));
    if (reserver) await expect(main).not.toContainText(reserver.name);

    await actAs(page, { unitId: unit.id });
    await page.goto("/estacionamientos");
    await cancel.click();
    await expect(cancel).toHaveCount(0);
  });

  test("reserva varios estacionamientos de una vez", { tag: CRITICAL }, async ({ page }, testInfo) => {
    const index = testInfo.project.name === "mobile" ? 0 : 1;
    const unit = demo.units[14 + index];
    // * Los del medio: los últimos los reservan otros tests a la misma hora.
    const spots = config.parking.spots.filter((item) => !item.accessible).slice(3 + index * 2, 5 + index * 2);
    await actAs(page, { unitId: unit.id });
    await page.goto("/estacionamientos");
    await page.getByLabel("Día", { exact: true }).selectOption({ label: "Mañana" });
    await page.getByLabel("Duración").selectOption({ label: "1 h" });
    for (const spot of spots)
      await page.getByRole("checkbox", { name: spot.label, exact: true }).check({ force: true });
    await page.getByRole("button", { name: "Reservar 2 estacionamientos" }).click();
    await expect(notification(page, `Reservados: ${spots[0].label} y ${spots[1].label}`)).toBeVisible();

    // * Son dos reservas: cada una se cancela por separado.
    for (const spot of spots) {
      const cancel = page.getByRole("button", { name: new RegExp(`^Cancelar ${spot.label}, Mañana`) });
      await cancel.click();
      await expect(cancel).toHaveCount(0);
    }
  });

  test(
    "el de personas con discapacidad pide aceptar mover el vehículo",
    { tag: CRITICAL },
    async ({ page }, testInfo) => {
      const index = testInfo.project.name === "mobile" ? 0 : 1;
      const unit = demo.units[28 + index];
      const spot = config.parking.spots.filter((item) => item.accessible)[index];
      await actAs(page, { unitId: unit.id });
      await page.goto("/estacionamientos");
      await page.getByLabel("Día", { exact: true }).selectOption({ label: "Mañana" });
      await page.getByLabel("Duración").selectOption({ label: "1 h" });

      // * Uno común no lo pide.
      const terms = page.getByRole("checkbox", { name: /Me comprometo a mover mi vehículo/ });
      const common = config.parking.spots.find((item) => !item.accessible)!;
      const commonBox = page.getByRole("checkbox", { name: common.label, exact: true });
      await commonBox.check({ force: true });
      await expect(terms).toHaveCount(0);
      await commonBox.uncheck({ force: true });

      await page
        .getByRole("checkbox", { name: `${spot.label} (para personas con discapacidad)`, exact: true })
        .check({ force: true });
      await terms.check();
      await page.getByRole("button", { name: "Reservar" }).click();
      await expect(notification(page, `Reservado: ${spot.label}`)).toBeVisible();
      const cancel = page.getByRole("button", { name: new RegExp(`^Cancelar ${spot.label}, Mañana`) });
      await cancel.click();
      await expect(cancel).toHaveCount(0);
    },
  );

  test("el inicio anticipa lo reservado para más tarde hoy, sin decir quién", async ({ page }, testInfo) => {
    const index = testInfo.project.name === "mobile" ? 0 : 1;
    const unit = demo.units[18 + index];
    const spot = config.parking.spots.filter((item) => !item.accessible)[index];
    await actAs(page, { unitId: unit.id });
    await page.goto("/estacionamientos");
    await expect(page.getByLabel("Desde")).toBeVisible();
    const today = await page.getByLabel("Día", { exact: true }).locator("option", { hasText: "Hoy" }).count();
    const times = await page.getByLabel("Desde").locator("option").count();
    // * El primer bloque ya empezó: hace falta otro más tarde hoy.
    test.skip(!today || times < 3, "Cerca de la medianoche no quedan horarios para más tarde hoy.");
    await page.getByLabel("Desde").selectOption({ index: times - 1 });
    await page.getByLabel("Duración").selectOption({ index: 0 });
    await page.getByRole("checkbox", { name: spot.label, exact: true }).check({ force: true });
    await page.getByRole("button", { name: "Reservar" }).click();
    await expect(notification(page, `Reservado: ${spot.label}`)).toBeVisible();

    const neighbor = demo.units[5 + index];
    await actAs(page, { unitId: neighbor.id });
    const line = page.getByRole("main").getByText(/^Hoy: \d+ reservados? (de|desde)/);
    for (const path of ["/", "/estacionamientos"]) {
      await page.goto(path);
      await expect(line).toBeVisible();
      await expect(page.getByRole("main")).not.toContainText(new RegExp(`\\b${unit.label}\\b`));
    }
  });

  test("muestra las normas activas del estacionamiento antes de reservar", async ({ page }) => {
    const notices = activeNotices(config.parking.notices ?? [], config.features);
    await page.goto("/estacionamientos");
    const region = page.getByRole("complementary", { name: "Antes de reservar" });
    if (notices.length === 0) await expect(region).toHaveCount(0);
    for (const notice of notices) await expect(region).toContainText(notice.message);
  });

  test("en celular la navegación es una barra inferior con Más; en computador, una barra lateral", async ({
    page,
  }, testInfo) => {
    await page.goto("/");
    const navigation = page.getByRole("navigation", { name: "Principal" }).filter({ visible: true });
    await expect(navigation).toHaveCount(1);
    const more = navigation.getByRole("button", { name: "Más", exact: true });
    if (testInfo.project.name === "mobile") {
      // * La barra queda abajo, dentro de la pantalla.
      const box = await navigation.boundingBox();
      const viewport = page.viewportSize();
      expect(box && viewport && box.y + box.height).toBeGreaterThan((viewport?.height ?? 0) - 2);
      // * Sin la pestaña Inicio: se llega con el logo del header.
      await expect(navigation.getByRole("link", { name: "Inicio" })).toHaveCount(0);
      await expect(page.getByRole("banner").locator('a[href="/"]')).toBeVisible();
      if (await more.count()) {
        await openNavigation(page);
        await expect(more).toHaveAttribute("aria-expanded", "true");
        await expect(navigation.getByRole("list", { name: "Más secciones" })).toBeVisible();
      }
    } else {
      await expect(more).toHaveCount(0);
      await expect(navigation.getByRole("link", { name: "Inicio" })).toHaveAttribute("aria-current", "page");
      await expect(page.getByRole("complementary").getByRole("navigation", { name: "Principal" })).toBeVisible();
    }
  });

  test("en computador, el botón ☰ comprime la barra lateral a solo íconos y se recuerda", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "La barra lateral es del computador.");
    await page.goto("/");
    const sidebar = page
      .getByRole("complementary")
      .filter({ has: page.getByRole("navigation", { name: "Principal" }) });
    const toggle = page.getByRole("button", { name: "Menú lateral" });
    const width = async () => (await sidebar.boundingBox())?.width ?? 0;
    const full = await width();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect.poll(width).toBeLessThan(full / 2);
    // * El enlace conserva su nombre accesible aunque solo se vea el ícono.
    await expect(sidebar.getByRole("link", { name: "Inicio" })).toBeVisible();

    // * El script inicial la deja comprimida al recargar, sin saltar de ancho.
    await page.reload();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(await width()).toBeLessThan(full / 2);
  });
});

test.describe("ocupación de estacionamientos", () => {
  for (const role of ["concierge", "admin"] as const) {
    test(`el perfil ${role} entra directo a la ocupación desde la pestaña`, async ({ page }) => {
      await actAs(page, { role });
      // * Desde Mi Perfil: con el conserje de turno encendido (otro test lo enciende), el inicio lleva al turno.
      await page.goto("/perfil");
      await goToSection(page, config.labels.parking);
      await expect(page).toHaveURL(/\/estacionamientos\/ocupacion$/);
      await expect(page.getByRole("heading", { level: 1, name: "Ocupación de estacionamientos" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Reservas de hoy y próximas" })).toBeVisible();
      // * No reserva: no tiene vivienda.
      await expect(page.getByRole("heading", { name: "Reservar" })).toHaveCount(0);
    });
  }

  test("conserjería que abre la página de reservar va a la ocupación", async ({ page }) => {
    await actAs(page, { role: "concierge" });
    await page.goto("/estacionamientos");
    await expect(page).toHaveURL(/\/estacionamientos\/ocupacion$/);
  });

  test("conserjería no ve el muro ni las solicitudes hasta que la administración lo enciende", async ({ page }) => {
    // ! Solo se prueba apagado (como parte): encenderlo cambiaría lo que ve el otro proyecto en paralelo.
    await actAs(page, { role: "concierge" });
    await page.goto("/estacionamientos/ocupacion");
    const navigation = page.getByRole("navigation", { name: "Principal" }).first();
    await expect(navigation.getByRole("link", { name: config.labels.parking })).toBeAttached();
    for (const key of ["wall", "maintenance"] as const) {
      if (!config.modules[key]) continue;
      await expect(page.getByRole("link", { name: config.labels[key], exact: true })).toHaveCount(0);
    }
    if (config.modules.wall) {
      await page.goto("/muro");
      await expect(page.getByText("El muro está desactivado por la administración.")).toBeVisible();
    }
  });

  test("el super administrador con vivienda reserva y además llega a la ocupación", async ({ page }, testInfo) => {
    const { unit } = fixtureFor(testInfo.project.name);
    await actAs(page, { role: "superadmin", unitId: unit.id });
    await page.goto("/estacionamientos");
    await expect(page.getByRole("heading", { name: "Reservar" })).toBeVisible();
    await page.getByRole("link", { name: "Ocupación de estacionamientos" }).click();
    await expect(page).toHaveURL(/\/estacionamientos\/ocupacion$/);
  });

  for (const role of ["resident", "committee"] as const) {
    test(`el perfil ${role} no ve la ocupación`, async ({ page }) => {
      await actAs(page, { role });
      await page.goto("/estacionamientos");
      await expect(page.getByRole("heading", { name: "Reservar" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Ocupación de estacionamientos" })).toHaveCount(0);
      await page.goto("/estacionamientos/ocupacion");
      await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
    });
  }
});

test.describe("menú mientras carga", () => {
  // * Sin JavaScript, la página se queda como llega primero: así se ve lo que hay antes del menú del perfil.
  test.use({ javaScriptEnabled: false });

  test("muestra su esqueleto, no un menú provisorio", async ({ page }) => {
    await actAs(page, { role: "admin" });
    await page.goto("/");
    await expect(page.locator("[data-nav-skeleton]").filter({ visible: true })).toHaveCount(1);
    await expect(page.getByRole("navigation", { name: "Principal" }).filter({ visible: true })).toHaveCount(0);
  });

  test("en alto contraste, el esqueleto se distingue del fondo", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await page.goto("/");
    const color = (element: Element) => getComputedStyle(element).backgroundColor;
    const block = page.locator("[data-nav-skeleton] [data-skeleton]").filter({ visible: true }).first();
    expect(await block.evaluate(color)).not.toBe(await page.locator("body").evaluate(color));
  });
});

test.describe("comunidad", () => {
  test.skip(!config.modules.community, "El condominio no tiene el módulo de comunidad.");

  test("muestra contactos que se pueden llamar o escribir", async ({ page }) => {
    await page.goto("/");
    await goToSection(page, config.labels.community);
    await expect(page.getByRole("heading", { level: 1, name: config.labels.community })).toBeVisible();
    const contacts = page.getByRole("region", { name: "Contactos" });
    await expect(contacts.getByRole("link", { name: /^(Llamar|Escribir) a / }).first()).toBeVisible();
  });
});

/**
 * ! Solo se verifica quién ve la administración, sin apagar módulos: los proyectos corren en
 * ! paralelo contra el mismo almacenamiento y apagar estacionamientos rompería sus otras pruebas.
 * ! El encendido y apagado se cubre en data.test.ts y ModuleToggleList.test.tsx.
 */
test.describe("perfiles", () => {
  test("un vecino no ve la administración", async ({ page }) => {
    await actAs(page, { role: "resident" });
    await page.goto("/");
    await openNavigation(page);
    await expect(page.getByRole("navigation", { name: "Principal" }).filter({ visible: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Administración" })).toHaveCount(0);

    await page.goto("/administracion");
    await expect(page.getByRole("switch")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
  });

  test("la administración ve el interruptor de cada módulo", async ({ page }) => {
    await actAs(page, { role: "admin" });
    await page.goto("/");
    await goToSection(page, "Administración");
    await expect(page).toHaveURL(/\/administracion$/);
    await expect(page.getByRole("switch", { name: config.labels.parking })).toHaveAttribute("aria-checked", "true");
    if (config.modules.community && config.features.communityDocuments) {
      await openSections(page, config.labels.community);
      await expect(page.getByRole("switch", { name: "Documentos y formularios" })).toBeEnabled();
    }
  });
});

test.describe("PWA", () => {
  test("publica un manifest instalable", async ({ request }) => {
    const response = await request.get("/manifest.webmanifest");
    expect(response.ok()).toBe(true);
    const manifest = await response.json();
    expect(manifest).toMatchObject({
      name: config.name,
      short_name: config.shortName,
      display: "standalone",
      start_url: "/",
    });
    for (const icon of manifest.icons as { src: string }[]) {
      expect((await request.get(icon.src)).ok(), icon.src).toBe(true);
    }
  });

  test("no se indexa en buscadores", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
});
