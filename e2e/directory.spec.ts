import { expect, test, type Page } from "@playwright/test";
import { config, notification } from "./site";
import { actAs } from "./session";

/**
 * * Directorio editable. Los proyectos corren en paralelo contra el mismo almacenamiento: cada uno edita
 * * su propio contacto (el 1.º en celular, el 2.º en escritorio) y en este archivo van en serie, para que
 * * el comité no pise lo que acaba de guardar la administración.
 * ! "El comité edita el directorio" solo se enciende (nunca se apaga aquí): apagarlo rompería al otro proyecto.
 */
test.describe.configure({ mode: "serial" });
test.skip(!config.modules.community, "El condominio no tiene el módulo de comunidad.");

const COMMITTEE_SWITCH = "El comité edita el directorio";

/** Nombre del contacto que edita este proyecto, leído de sus flechas ("Bajar a Ana Demo"). */
async function contactName(page: Page, index: number) {
  const label = await page
    .getByRole("button", { name: /^Bajar a / })
    .nth(index)
    .getAttribute("aria-label");
  return (label ?? "").replace(/^Bajar a /, "");
}

test("la administración cambia el teléfono de un contacto y se ve en Comunidad", async ({ page }, testInfo) => {
  const index = testInfo.project.name === "mobile" ? 0 : 1;
  const phone = index === 0 ? "+56 9 1111 2222" : "+56 9 3333 4444";
  await actAs(page, { role: "admin" });
  await page.goto("/administracion");
  await page.getByRole("link", { name: /Contactos, cuenta y documentos/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Directorio" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cuenta del condominio" })).toBeVisible();

  const name = await contactName(page, index);
  await page.locator(`summary[aria-label="Editar ${name}"]`).click();
  const panel = page.locator(`details:has(> summary[aria-label="Editar ${name}"])`);
  await panel.getByLabel(/Teléfono/).fill(phone.replace("+56 ", ""));
  await panel.getByRole("button", { name: "Guardar" }).click();
  await expect(notification(page, `${name}: datos guardados.`)).toBeVisible();

  await page.goto("/comunidad");
  await expect(page.getByRole("link", { name: `Llamar a ${name}: ${phone}` })).toBeVisible();
});

test("el comité edita lo simple solo cuando la administración lo habilita", async ({ page }, testInfo) => {
  test.skip(!config.features.communityCommitteeEdits, "El condominio no tiene esta sección contratada.");
  const index = testInfo.project.name === "mobile" ? 0 : 1;

  // * El comité no ve el interruptor: se lo da la administración.
  await actAs(page, { role: "committee" });
  await page.goto("/administracion");
  await expect(page.getByRole("switch", { name: config.labels.community })).toBeVisible();
  await expect(page.getByRole("switch", { name: COMMITTEE_SWITCH })).toHaveCount(0);

  await actAs(page, { role: "admin" });
  await page.goto("/administracion");
  const toggle = page.getByRole("switch", { name: COMMITTEE_SWITCH });
  if ((await toggle.getAttribute("aria-checked")) === "false") await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");

  await actAs(page, { role: "committee" });
  await page.goto("/comunidad");
  await page.getByRole("link", { name: "Editar directorio" }).click();
  await expect(page.getByRole("note")).toContainText("La administración te habilitó");
  await expect(page.getByRole("heading", { name: "Cuenta del condominio" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Documentos y formularios" })).toHaveCount(0);

  const name = await contactName(page, index);
  await page.locator(`summary[aria-label="Editar ${name}"]`).click();
  const panel = page.locator(`details:has(> summary[aria-label="Editar ${name}"])`);
  await expect(panel.getByLabel("Nombre")).toHaveCount(0);
  await panel.getByLabel(/Cargo/).fill("Vocal");
  await panel.getByRole("button", { name: "Guardar" }).click();
  await expect(notification(page, `${name}: datos guardados.`)).toBeVisible();
});
