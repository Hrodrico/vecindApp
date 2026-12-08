import { expect, test, type Page } from "@playwright/test";
import { config, notification, openSections } from "./site";
import { actAs } from "./session";
import { backend } from "./env";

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
  // * Se escribe sin espacios: el campo los agrega (phoneInput) y se guarda como "9 1111 2222".
  const phone = index === 0 ? "9 1111 2222" : "9 3333 4444";
  await actAs(page, { role: "admin" });
  await page.goto("/administracion");
  await page.getByRole("link", { name: /Contactos, cuenta y documentos/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Directorio" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cuenta del condominio" })).toBeVisible();

  const name = await contactName(page, index);
  await page.locator(`summary[aria-label="Editar ${name}"]`).click();
  const panel = page.locator(`details:has(> summary[aria-label="Editar ${name}"])`);
  await panel.getByLabel(/Teléfono/).fill(phone.replaceAll(" ", ""));
  await expect(panel.getByLabel(/Teléfono/)).toHaveValue(phone);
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
  await openSections(page, config.labels.community);
  await expect(page.getByRole("switch", { name: "Documentos y formularios" })).toBeVisible();
  await expect(page.getByRole("switch", { name: COMMITTEE_SWITCH })).toHaveCount(0);

  await actAs(page, { role: "admin" });
  await page.goto("/administracion");
  await openSections(page, config.labels.community);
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

test("sin correo del comité, Administración avisa hasta que se agrega", async ({ page, browser }, testInfo) => {
  test.skip(!config.features.requestsCommitteeCopy, "El condominio no tiene la copia al comité.");
  // * Borra y vuelve a poner el correo compartido: solo en un proyecto, para no pisarse con el otro.
  test.skip(testInfo.project.name !== "mobile", "Cambia un dato compartido por los dos proyectos.");
  const notice = (p: Page) => p.getByRole("status").filter({ hasText: "El comité no tiene correo" });

  await actAs(page, { role: "committee" });
  await page.goto("/administracion");
  await openSections(page, config.labels.maintenance);
  const email = page.getByRole("textbox", { name: "Correo del comité" });
  const saved = await email.inputValue();
  await email.fill("");
  await page.getByRole("button", { name: "Guardar correo" }).click();
  await expect(notification(page, "Correo del comité borrado.")).toBeVisible();

  // * El aviso aparece arriba; la X lo oculta en esta sesión del navegador.
  await page.reload();
  await expect(notice(page)).toBeVisible();
  // * Con el aviso, el desplegable de Solicitudes parte abierto y el enlace lleva al campo.
  await expect(page.getByRole("textbox", { name: "Correo del comité" })).toBeVisible();
  await page.getByRole("button", { name: "Ocultar aviso del correo del comité" }).click();
  await expect(notice(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Correo del comité" })).toBeVisible();
  await expect(notice(page)).toHaveCount(0);

  // * En una sesión nueva vuelve a aparecer.
  const other = await browser.newPage();
  await actAs(other, { role: "committee" });
  await other.goto("/administracion");
  await expect(notice(other)).toBeVisible();
  await other.close();

  // * Con el correo guardado, desaparece.
  await page.getByRole("textbox", { name: "Correo del comité" }).fill(saved || "comite@demo.invalid");
  await page.getByRole("button", { name: "Guardar correo" }).click();
  await expect(notification(page, /Correo del comité guardado/)).toBeVisible();
  await page.reload();
  await expect(notice(page)).toHaveCount(0);
});

test("subir y bajar mueve el contacto de inmediato, sin guardar dos veces con un doble clic", async ({
  page,
}, testInfo) => {
  /**
   * * Solo en un proyecto (escritorio en demo; con Supabase hay solo celular) y con el 3.er contacto del
   * * primer grupo, que no es el que edita el otro proyecto (el 1.º).
   */
  test.skip(backend === "demo" && testInfo.project.name !== "desktop", "Cambia el orden compartido.");
  await actAs(page, { role: "admin" });
  await page.goto("/administracion/directorio");
  const list = page
    .getByRole("list")
    .filter({ has: page.getByRole("button", { name: /^Subir a / }) })
    .first();
  const items = list.getByRole("listitem");
  // * La lista llega por streaming: se espera antes de contar.
  await expect(items.first()).toBeVisible();
  test.skip((await items.count()) < 3, "El primer grupo no tiene 3 contactos.");
  const order = async () =>
    (await list
      .getByRole("button", { name: /^Bajar a / })
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute("aria-label")?.replace(/^Bajar a /, "")),
      )) as string[];
  const before = await order();
  const name = before[2];

  // * Un doble clic sube una sola posición: el segundo llega mientras se guarda el primero.
  await list.getByRole("button", { name: `Subir a ${name}` }).dblclick();
  await expect.poll(order).toEqual([before[0], name, before[1], ...before.slice(3)]);
  await expect(list).not.toHaveAttribute("aria-busy");
  await page.reload();
  await expect.poll(order).toEqual([before[0], name, before[1], ...before.slice(3)]);

  // * Vuelve a su lugar, para dejar el orden como estaba.
  await list.getByRole("button", { name: `Bajar a ${name}` }).click();
  await expect(list).not.toHaveAttribute("aria-busy");
  await page.reload();
  await expect.poll(order).toEqual(before);
});
