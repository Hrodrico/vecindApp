import { expect, test, type Page } from "@playwright/test";
import { shortName } from "../src/lib/wall";
import { CRITICAL } from "./env";
import { actAs } from "./session";
import { config, demo, notification } from "./site";

/**
 * * Móvil y escritorio corren en paralelo contra el mismo almacenamiento en memoria: cada proyecto usa una casa con
 * * dos personas (para entregar a quien no es el destinatario) y una descripción con su nombre.
 */
function fixtureFor(projectName: string, retry: number) {
  const unit = demo.units[projectName === "mobile" ? 32 : 43];
  // * La caseta los ve con el nombre corto.
  const [recipient, other] = demo.residents
    .filter((resident) => resident.unitId === unit.id)
    .map((resident) => ({ ...resident, name: shortName(resident.name) }));
  return { unit, recipient, other, description: `${projectName} ${retry + 1}` };
}

// * El anuncio usa otra empresa: registrar una de la misma, en otro test a la vez, lo borraría.
const [courier, expectedCourier, rejectedCourier] = config.parcels.couriers;
const card = (page: Page, description: string) => page.getByRole("article").filter({ hasText: description });

/** Elige la casa. El campo siguiente se habilita al elegirla: si no, la página aún no responde y se reintenta. */
async function chooseUnit(page: Page, label: string) {
  const recipient = page.getByLabel("Para quién es");
  await expect(async () => {
    if (await recipient.isEnabled()) return;
    const unit = page.getByRole("combobox", { name: "Vivienda" });
    // * Vacío primero: escribir lo mismo no avisa al campo y la lista no se abre.
    await unit.fill("");
    await unit.fill(label);
    await page.getByRole("listbox").getByRole("option", { name: label, exact: true }).click({ timeout: 1000 });
    await expect(recipient).toBeEnabled({ timeout: 1000 });
  }).toPass();
  return recipient;
}

/** Registra una encomienda hasta la confirmación. */
async function register(page: Page, data: { unit: string; recipient: string; description: string }) {
  await page.goto("/encomiendas");
  const recipient = await chooseUnit(page, data.unit);
  await recipient.selectOption({ label: data.recipient });
  await page.getByLabel("Empresa", { exact: true }).selectOption(courier.id);
  await page.getByLabel(/^Cómo es/).fill(data.description);
}

test.describe("encomiendas", () => {
  test.skip(!config.modules.parcels, "El condominio no tiene el módulo de encomiendas.");

  test(
    "la conserjería la registra, el destinatario la ve y otra persona de la casa la retira",
    { tag: CRITICAL },
    async ({ page }, testInfo) => {
      const { unit, recipient, other, description: base } = fixtureFor(testInfo.project.name, testInfo.retry);
      const description = `Caja entregada ${base}`;

      await actAs(page, { role: "concierge" });
      await register(page, { unit: unit.label, recipient: recipient.name, description });
      await page.getByLabel("Agregar foto").setInputFiles("public/logos/santa-herminia-mark.png");
      await page.getByRole("button", { name: "Revisar y avisar" }).click();
      await expect(page.getByRole("heading", { name: "Revisa antes de avisar" })).toBeVisible();
      await expect(page.getByText(`El aviso le llega solo a ${recipient.name}.`)).toBeVisible();
      await page.getByRole("button", { name: "Confirmar y avisar" }).click();
      await expect(notification(page, `Encomienda registrada: ${unit.label}`)).toBeVisible();
      await expect(page.getByRole("button", { name: `Registrar otra para ${unit.label}` })).toBeVisible();

      // * Al destinatario le llega el aviso, con enlace a la suya y su foto.
      await actAs(page, { unitId: unit.id });
      await page.goto("/notificaciones");
      await page.getByText("Llegó una encomienda para ti").filter({ visible: true }).first().click();
      const own = card(page, description);
      await expect(own).toBeVisible();
      await own.getByRole("button", { name: "Ver la foto del paquete" }).click();
      await expect(own.getByRole("img", { name: "Foto del paquete" })).toBeVisible();
      const photo = await own.getByRole("img", { name: "Foto del paquete" }).getAttribute("src");

      // * Un vecino de otra casa no la ve, ni su foto.
      await actAs(page, { unitId: demo.units[20].id });
      await page.goto("/encomiendas");
      await expect(page.getByRole("heading", { name: /^Por retirar/ })).toBeVisible();
      await expect(card(page, description)).toHaveCount(0);
      expect((await page.request.get(photo!)).status()).toBe(404);

      // * La retira la otra persona de la casa: la caseta ve para quién es y el destinatario se entera.
      await actAs(page, { role: "concierge" });
      await page.goto("/encomiendas");
      const pending = card(page, description);
      const deliver = pending.getByRole("button", { name: "Entregar" });
      await expect(async () => {
        if ((await deliver.getAttribute("aria-expanded")) !== "true") await deliver.click();
        await expect(pending.getByText("¿Quién la retira?")).toBeVisible({ timeout: 1000 });
      }).toPass();
      await pending.getByRole("radio", { name: other.name }).check();
      await expect(pending.getByText(/^Es para /)).toBeVisible();
      await pending.getByRole("button", { name: "Confirmar entrega" }).click();
      await expect(notification(page, /^Entregada a /)).toBeVisible();
      await expect(pending).toHaveCount(0);

      await actAs(page, { unitId: unit.id });
      await page.goto("/notificaciones");
      await expect(
        page
          .getByText(/ retiró tu encomienda$/)
          .filter({ visible: true })
          .first(),
      ).toBeVisible();
    },
  );

  test("si no es suya, la caseta corrige el destinatario antes de entregarla", async ({ page }, testInfo) => {
    const { unit, recipient, other, description: base } = fixtureFor(testInfo.project.name, testInfo.retry);
    const description = `Caja equivocada ${base}`;
    await actAs(page, { role: "concierge" });
    await register(page, { unit: unit.label, recipient: recipient.name, description });
    await page.getByRole("button", { name: "Revisar y avisar" }).click();
    await page.getByRole("button", { name: "Confirmar y avisar" }).click();
    await expect(notification(page, `Encomienda registrada: ${unit.label}`)).toBeVisible();

    await actAs(page, { unitId: unit.id });
    await page.goto("/encomiendas");
    const own = card(page, description);
    await expect(async () => {
      const reject = own.getByRole("button", { name: "No es mío" });
      if ((await reject.getAttribute("aria-expanded")) !== "true") await reject.click();
      await expect(own.getByRole("button", { name: "Sí, no es mía" })).toBeVisible({ timeout: 1000 });
    }).toPass();
    await own.getByRole("button", { name: "Sí, no es mía" }).click();
    await expect(own.getByText("En revisión")).toBeVisible();

    await actAs(page, { role: "concierge" });
    await page.goto("/encomiendas");
    const pending = card(page, description);
    await expect(pending.getByText("Revisar destinatario")).toBeVisible();
    const correct = pending.getByRole("button", { name: "Corregir destinatario" });
    await expect(async () => {
      if ((await correct.getAttribute("aria-expanded")) !== "true") await correct.click();
      await expect(pending.getByLabel("Para quién es")).toBeVisible({ timeout: 1000 });
    }).toPass();
    await pending.getByLabel("Para quién es").selectOption({ label: other.name });
    await pending.getByRole("button", { name: "Guardar destinatario" }).click();
    await expect(notification(page, `Destinatario guardado: ${unit.label}`)).toBeVisible();
    await expect(pending.getByRole("button", { name: "Entregar" })).toBeVisible();

    // * Ya no es de quien la rechazó.
    await actAs(page, { unitId: unit.id });
    await page.goto("/encomiendas");
    await expect(page.getByRole("heading", { name: /^Por retirar/ })).toBeVisible();
    await expect(card(page, description)).toHaveCount(0);
  });

  test("el vecino avisa que espera una y la caseta la ve al elegir su casa", async ({ page }, testInfo) => {
    const { unit, recipient } = fixtureFor(testInfo.project.name, testInfo.retry);
    await actAs(page, { unitId: unit.id });
    await page.goto("/encomiendas");
    const form = page.getByRole("region", { name: "Avisar que espero una" });
    await expect(async () => {
      if (!(await form.getByLabel("Empresa").isVisible())) await form.getByText("Avisar que espero una").click();
      await form.getByLabel("Empresa").selectOption(expectedCourier.id);
      await form.getByRole("button", { name: "Avisar", exact: true }).click();
      await expect(page.getByRole("list", { name: "Encomiendas que esperas" })).toContainText(expectedCourier.label, {
        timeout: 3000,
      });
    }).toPass();

    await actAs(page, { role: "concierge" });
    await page.goto("/encomiendas");
    await chooseUnit(page, unit.label);
    await page
      .getByRole("status")
      .filter({ hasText: expectedCourier.label })
      .getByRole("button", { name: "Es esta" })
      .first()
      .click();
    await expect(page.getByLabel("Para quién es").locator("option:checked")).toHaveText(recipient.name);
    await expect(page.getByLabel("Empresa", { exact: true })).toHaveValue(expectedCourier.id);
  });

  test("el vecino pide no recibir una y la caseta la rechaza, en cualquier turno", async ({ page }, testInfo) => {
    const { unit, description: base } = fixtureFor(testInfo.project.name, testInfo.retry);
    const note = `Compra anulada ${base}`;
    await actAs(page, { unitId: unit.id });
    await page.goto("/encomiendas");
    const form = page.getByRole("region", { name: "Avisar que espero una" });
    await expect(async () => {
      if (!(await form.getByLabel("Empresa").isVisible())) await form.getByText("Avisar que espero una").click();
      await form.getByLabel("Empresa").selectOption(rejectedCourier.id);
      await form.getByRole("radio", { name: /^No recibirla/ }).check();
      await form.getByLabel(/^Cómo reconocerla/).fill(note);
      await form.getByRole("button", { name: "Avisar", exact: true }).click();
      await expect(page.getByRole("list", { name: "Encomiendas que esperas" })).toContainText(note, { timeout: 3000 });
    }).toPass();

    await actAs(page, { role: "concierge" });
    await page.goto("/encomiendas");
    const instruction = page
      .getByRole("list", { name: /^Indicaciones de los vecinos/ })
      .getByRole("listitem")
      .filter({ hasText: note });
    await expect(instruction.getByText("No recibir", { exact: true })).toBeVisible();
    const refuse = instruction.getByRole("button", { name: "La rechacé", exact: true });
    await expect(async () => {
      if ((await refuse.getAttribute("aria-expanded")) !== "true") await refuse.click();
      await expect(instruction.getByRole("button", { name: "Sí, la rechacé" })).toBeVisible({ timeout: 1000 });
    }).toPass();
    await instruction.getByRole("button", { name: "Sí, la rechacé" }).click();
    await expect(notification(page, "Anotado: no se recibió")).toBeVisible();
    await expect(instruction).toHaveCount(0);
    await page.goto("/encomiendas/historial");
    await expect(card(page, note).getByText("No recibida", { exact: true })).toBeVisible();

    await actAs(page, { unitId: unit.id });
    await page.goto("/notificaciones");
    await expect(
      page
        .getByText(/no recibió tu encomienda$/)
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
  });

  test("una carta certificada se avisa como tal aunque nadie la haya anunciado", async ({ page }, testInfo) => {
    const { unit, recipient, description: base } = fixtureFor(testInfo.project.name, testInfo.retry);
    const description = `Sobre ${base}`;
    await actAs(page, { role: "concierge" });
    await register(page, { unit: unit.label, recipient: recipient.name, description });
    await page.getByRole("radio", { name: "Carta certificada" }).check();
    await page.getByRole("button", { name: "Revisar y avisar" }).click();
    await page.getByRole("button", { name: "Confirmar y avisar" }).click();
    await expect(notification(page, `Encomienda registrada: ${unit.label}`)).toBeVisible();

    await actAs(page, { unitId: unit.id });
    await page.goto("/notificaciones");
    await page.getByText("Llegó una carta certificada para ti").filter({ visible: true }).first().click();
    await expect(card(page, description).getByText("Carta certificada", { exact: true })).toBeVisible();
  });
});
