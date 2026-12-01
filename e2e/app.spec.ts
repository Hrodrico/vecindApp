import { expect, test, type Page } from "@playwright/test";
import { config, demo } from "./site";

/**
 * * Cada proyecto (móvil y escritorio) usa su propia vivienda y estacionamiento: corren en
 * * paralelo contra el mismo servidor y su almacenamiento en memoria.
 */
function fixtureFor(projectName: string) {
  const index = projectName === "mobile" ? 1 : 2;
  const spots = config.parking.spots.filter((spot) => !spot.accessible);
  return { unit: demo.units[index], spot: spots[spots.length - index] };
}

async function useUnit(page: Page, unitId: string) {
  await page.context().addCookies([{ name: "demo_unit", value: unitId, url: "http://localhost:3100" }]);
}

async function useRole(page: Page, role: string) {
  await page.context().addCookies([{ name: "demo_role", value: role, url: "http://localhost:3100" }]);
}

test.describe("app de vecinos", () => {
  test("el inicio saluda con la vivienda y lleva a estacionamientos", async ({ page }, testInfo) => {
    const { unit } = fixtureFor(testInfo.project.name);
    await useUnit(page, unit.id);
    await page.goto("/");
    await expect(page.getByRole("main").getByText(unit.label, { exact: true })).toBeVisible();

    await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: config.labels.parking }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/estacionamientos$/);
    await expect(page.getByRole("heading", { level: 1, name: config.labels.parking })).toBeVisible();
  });

  test("reserva un estacionamiento y luego la cancela", async ({ page }, testInfo) => {
    const { unit, spot } = fixtureFor(testInfo.project.name);
    await useUnit(page, unit.id);
    await page.goto("/estacionamientos");

    /**
     * * Mañana a la primera hora ofrecida, por 1 hora: siempre en el futuro y dentro de la ventana,
     * * aunque la anticipación sea de solo 1 día (una hora fija queda fuera según cuándo corra el test).
     */
    await page.getByLabel("Día").selectOption({ label: "Mañana" });
    const from = page.getByLabel("Desde");
    const startTime = await from.locator("option").first().getAttribute("value");
    if (!startTime) throw new Error("No hay horarios disponibles para mañana.");
    await from.selectOption(startTime);
    await page.getByLabel("Duración").selectOption({ label: "1 h" });
    await page.getByRole("radio", { name: spot.label, exact: true }).check({ force: true });
    await page.getByRole("button", { name: "Reservar" }).click();

    await expect(page.getByRole("status")).toContainText(`Reservado: ${spot.label}`);
    const cancel = page.getByRole("button", { name: new RegExp(`^Cancelar ${spot.label}, Mañana, ${startTime}`) });
    await expect(cancel).toBeVisible();

    // * Privacidad: otro vecino no ve la grilla "Ahora" ni la casa o el nombre de quien reservó.
    const neighbor = demo.units[20 + demo.units.indexOf(unit)];
    const reserver = demo.residents.find((resident) => resident.unitId === unit.id);
    await useUnit(page, neighbor.id);
    await page.goto("/estacionamientos");
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { name: "Reservar" })).toBeVisible();
    await expect(main.getByRole("heading", { name: "Ahora" })).toHaveCount(0);
    await expect(main).not.toContainText(new RegExp(`\\b${unit.label}\\b`));
    if (reserver) await expect(main).not.toContainText(reserver.name);

    await useUnit(page, unit.id);
    await page.goto("/estacionamientos");
    await cancel.click();
    await expect(cancel).toHaveCount(0);
  });

  test("muestra las normas activas del estacionamiento antes de reservar", async ({ page }) => {
    const notices = (config.parking.notices ?? []).filter((notice) => notice.enabled);
    await page.goto("/estacionamientos");
    const region = page.getByRole("complementary", { name: "Antes de reservar" });
    if (notices.length === 0) await expect(region).toHaveCount(0);
    for (const notice of notices) await expect(region).toContainText(notice.message);
  });

  test("las pestañas inferiores solo se muestran en móvil", async ({ page }, testInfo) => {
    await page.goto("/");
    const tabs = page.getByRole("navigation", { name: "Principal" }).filter({ has: page.getByRole("link", { name: "Inicio" }) });
    const visible = await tabs.filter({ visible: true }).count();
    expect(visible).toBe(1);
    const homeLink = page.getByRole("link", { name: "Inicio" }).filter({ visible: true });
    await expect(homeLink).toHaveAttribute("aria-current", "page");
    if (testInfo.project.name === "mobile") {
      const box = await homeLink.boundingBox();
      const viewport = page.viewportSize();
      expect(box && viewport && box.y > viewport.height / 2).toBe(true);
    }
  });
});

test.describe("ocupación de estacionamientos", () => {
  for (const role of ["concierge", "admin"]) {
    test(`el perfil ${role} entra directo a la ocupación desde la pestaña`, async ({ page }) => {
      await useRole(page, role);
      await page.goto("/");
      await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: config.labels.parking }).filter({ visible: true }).click();
      await expect(page).toHaveURL(/\/estacionamientos\/ocupacion$/);
      await expect(page.getByRole("heading", { level: 1, name: "Ocupación de estacionamientos" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Reservas de hoy y próximas" })).toBeVisible();
      // * No reserva: no tiene vivienda.
      await expect(page.getByRole("heading", { name: "Reservar" })).toHaveCount(0);
    });
  }

  test("conserjería que abre la página de reservar va a la ocupación", async ({ page }) => {
    await useRole(page, "concierge");
    await page.goto("/estacionamientos");
    await expect(page).toHaveURL(/\/estacionamientos\/ocupacion$/);
  });

  test("el super administrador con vivienda reserva y además llega a la ocupación", async ({ page }, testInfo) => {
    const { unit } = fixtureFor(testInfo.project.name);
    await useUnit(page, unit.id);
    await useRole(page, "superadmin");
    await page.goto("/estacionamientos");
    await expect(page.getByRole("heading", { name: "Reservar" })).toBeVisible();
    await page.getByRole("link", { name: "Ir a Ocupación de estacionamientos" }).click();
    await expect(page).toHaveURL(/\/estacionamientos\/ocupacion$/);
  });

  for (const role of ["resident", "committee"]) {
    test(`el perfil ${role} no ve la ocupación`, async ({ page }) => {
      await useRole(page, role);
      await page.goto("/estacionamientos");
      await expect(page.getByRole("heading", { name: "Reservar" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Ir a Ocupación de estacionamientos" })).toHaveCount(0);
      await page.goto("/estacionamientos/ocupacion");
      await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
    });
  }
});

test.describe("comunidad", () => {
  test.skip(!config.modules.community, "El condominio no tiene el módulo de comunidad.");

  test("muestra contactos que se pueden llamar o escribir", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: config.labels.community }).filter({ visible: true }).click();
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
    await useRole(page, "resident");
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Inicio" }).filter({ visible: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Administración" })).toHaveCount(0);

    await page.goto("/administracion");
    await expect(page.getByRole("switch")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
  });

  test("el comité llega a la administración y ve el interruptor de cada módulo", async ({ page }) => {
    await useRole(page, "committee");
    await page.goto("/");
    await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Administración" }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/administracion$/);
    await expect(page.getByRole("switch", { name: config.labels.parking })).toHaveAttribute("aria-checked", "true");
    if (config.modules.community && config.features.communityDocuments) {
      await expect(page.getByRole("switch", { name: "Documentos y formularios" })).toBeEnabled();
    }
  });
});

test.describe("PWA", () => {
  test("publica un manifest instalable", async ({ request }) => {
    const response = await request.get("/manifest.webmanifest");
    expect(response.ok()).toBe(true);
    const manifest = await response.json();
    expect(manifest).toMatchObject({ name: config.name, short_name: config.shortName, display: "standalone", start_url: "/" });
    for (const icon of manifest.icons as { src: string }[]) {
      expect((await request.get(icon.src)).ok(), icon.src).toBe(true);
    }
  });

  test("no se indexa en buscadores", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
});
