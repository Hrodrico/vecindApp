import { expect, test } from "@playwright/test";
import { actAs } from "./session";
import { config, demo, notification } from "./site";

/**
 * * Comité: la administración elige a los responsables y qué pueden hacer. Plan: solo el super administrador.
 * ! El plan y los permisos no se cambian aquí (los dos proyectos comparten el almacenamiento): eso lo cubren
 * ! data.test.ts y committee_and_plan.test.sql.
 */
const member = demo.residents.find((resident) => resident.role === "committee");

test("solo los responsables del comité tienen sus permisos", async ({ page }, testInfo) => {
  test.skip(!config.modules.wall || !member?.unitId, "El condominio no tiene muro o comité de ejemplo.");
  test.skip(testInfo.project.name !== "mobile", "Cambia a una persona que comparten los dos proyectos.");
  if (!member?.unitId) return;

  await actAs(page, { role: "admin" });
  await page.goto("/administracion");
  await page.getByRole("link", { name: /Responsables y permisos/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Comité" })).toBeVisible();
  const toggle = page.getByRole("switch", { name: member.name, exact: true });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");

  await actAs(page, { role: "committee", unitId: member.unitId });
  await page.goto("/muro");
  await expect(page.getByRole("heading", { level: 1, name: config.labels.wall })).toBeVisible();
  await expect(page.getByText("Nueva publicación")).toHaveCount(0);

  await actAs(page, { role: "admin" });
  await page.goto("/administracion/comite");
  await page.getByRole("switch", { name: member.name, exact: true }).click();
  await expect(page.getByRole("switch", { name: member.name, exact: true })).toHaveAttribute("aria-checked", "true");

  await actAs(page, { role: "committee", unitId: member.unitId });
  await page.goto("/muro");
  await expect(page.getByText("Nueva publicación").first()).toBeVisible();

  // * Le llega el aviso con lo que puede hacer, y en Vecinos se ve que es responsable.
  await page.goto("/notificaciones");
  const notice = page.getByRole("main").getByRole("button", { name: /Eres responsable del comité/ });
  await expect(notice).toContainText("Ahora puedes publicar y moderar el muro");
  await actAs(page, { role: "admin" });
  await page.goto("/administracion/vecinos");
  await expect(page.getByText("Comité · Responsable").first()).toBeVisible();
});

test("el comité no elige sus permisos ni la administración ve el plan", async ({ page }) => {
  await actAs(page, { role: "committee" });
  await page.goto("/administracion/comite");
  await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();

  await actAs(page, { role: "admin" });
  await page.goto("/administracion/plan");
  await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
});

test("el super administrador ve los módulos contratados", async ({ page }) => {
  await actAs(page, { role: "superadmin" });
  await page.goto("/administracion");
  await page.getByRole("link", { name: /Qué incluye el plan/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Módulos contratados" })).toBeVisible();
  await expect(page.getByRole("switch", { name: config.labels.parking })).toHaveAttribute("aria-checked", "true");
});

test("el buscador de Administración lleva a la opción, aunque su panel esté cerrado", async ({ page }) => {
  await actAs(page, { role: "admin" });
  await page.goto("/administracion");
  const search = page.getByRole("searchbox", { name: "Buscar una opción" });
  await search.fill("certificado");
  // * También aparecen los datos del PDF: se elige el interruptor, por su descripción.
  await page
    .getByRole("link", { name: /Certificado de residencia/ })
    .filter({ hasText: "Los vecinos lo piden desde la app" })
    .click();
  const toggle = page.getByRole("switch", { name: "Certificado de residencia" });
  await expect(toggle).toBeInViewport();
  await expect(toggle).toBeFocused();

  // * La explicación completa va en el signo de pregunta.
  await page.getByRole("button", { name: "Más información: Certificado de residencia" }).click();
  await expect(page.getByText(/Llega a la administración por correo/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText(/Llega a la administración por correo/)).toBeHidden();
});

test("el cargo que elige la administración sale en el directorio de Comunidad", async ({ page }, testInfo) => {
  const position = config.committee.positions[1] ?? config.committee.positions[0];
  test.skip(!config.modules.community || !member?.unitId || !position, "Sin Comunidad o sin comité de ejemplo.");
  test.skip(testInfo.project.name !== "mobile", "Cambia a una persona que comparten los dos proyectos.");
  if (!member || !position) return;
  const label = position.femaleLabel ?? position.label;

  await actAs(page, { role: "admin" });
  await page.goto("/administracion/comite");
  const select = page.getByRole("combobox", { name: member.name, exact: true });
  const saved = await select.inputValue();
  await select.selectOption({ label });
  await page.getByRole("button", { name: "Guardar cargos" }).click();
  await expect(notification(page, "Cargos guardados")).toBeVisible();

  // * El comité de Comunidad sale de Vecinos: con su cargo y sin celular, porque la persona no lo eligió.
  await page.goto("/comunidad");
  const committee = page.getByRole("heading", { name: "Comité" }).locator("..");
  await expect(committee.getByText(new RegExp(`^${label} · `))).toBeVisible();

  // * Vuelve a dejar el cargo como estaba.
  await page.goto("/administracion/comite");
  await page.getByRole("combobox", { name: member.name, exact: true }).selectOption(saved);
  await page.getByRole("button", { name: "Guardar cargos" }).click();
  await expect(notification(page, "Cargos guardados")).toBeVisible();
});
