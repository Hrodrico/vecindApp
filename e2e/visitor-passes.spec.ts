import { expect, test } from "@playwright/test";
import { CRITICAL } from "./env";
import { expectReadableQr, readQr } from "./qr";
import { actAs } from "./session";
import { config, demo, notification } from "./site";

/** * Cada proyecto usa su vivienda y su RUT, que no se repiten en otro spec (ver frequent-visitors.spec.ts). */
function fixtureFor(projectName: string) {
  const mobile = projectName === "mobile";
  return {
    unit: demo.units[mobile ? 8 : 9],
    name: mobile ? "Movil" : "Escritorio",
    rut: mobile ? "66.666.666-6" : "77.777.777-7",
  };
}

test.describe("visitas autorizadas con QR", () => {
  test.skip(!config.modules.visitors || !config.features.visitorsPass, "El condominio no autoriza visitas con QR.");

  test(
    "la vivienda autoriza a una visita, la caseta la encuentra y a la vivienda le llega el aviso",
    { tag: CRITICAL },
    async ({ page }, testInfo) => {
      const { unit, name, rut } = fixtureFor(testInfo.project.name);
      const fullName = `${name} Autorizada`;

      await actAs(page, { unitId: unit.id });
      await page.goto("/visitas");
      await page.getByRole("link", { name: /Autorizar una visita/ }).click();
      await expect(page).toHaveURL(/\/visitas\/autorizadas$/);
      await page.getByLabel("Nombre", { exact: true }).fill(name);
      await page.getByLabel("Apellido", { exact: true }).fill("Autorizada");
      await page.getByLabel("RUT", { exact: true }).fill(rut);
      if (config.visitors.phone !== "hidden") await page.getByLabel(/^Teléfono/).fill("912345678");
      await page.getByRole("checkbox", { name: /llam/ }).check();
      await page.getByRole("button", { name: "Autorizar visita", exact: true }).click();
      await expect(notification(page, `Visita de ${fullName} autorizada`)).toBeVisible();

      // * El QR lleva solo un código: ni el nombre ni el RUT.
      const card = page.getByRole("article", { name: fullName });
      await card.getByText("Ver QR").click();
      const qr = card.getByRole("img", { name: `QR de ${fullName}` });
      await expect(qr).toHaveAttribute("data-code", /^acceso-previo:[0-9a-f-]{36}$/);
      await expectReadableQr(qr);
      // * La imagen que se envía por WhatsApp se dibuja aparte: también se lee y dice lo mismo.
      const downloading = page.waitForEvent("download");
      await card.getByRole("button", { name: "Descargar QR" }).click();
      expect(await readQr(await (await downloading).path())).toBe(await qr.getAttribute("data-code"));

      // * La caseta la elige en la lista de esperadas: no hay que escribir nada.
      await actAs(page, { role: "concierge" });
      await page.goto("/visitas");
      const expected = page.getByRole("button", { name: new RegExp(`${unit.label} · ${fullName}`) });
      await expected.click();
      await expect(page.getByLabel("RUT", { exact: true })).toHaveValue(rut);
      if (config.visitors.phone !== "hidden") await expect(page.getByLabel(/^Teléfono/)).toHaveValue("9 1234 5678");
      await expect(page.getByText(`No llames a ${unit.label}.`)).toBeVisible();
      await page.getByRole("button", { name: "Registrar ingreso" }).click();
      await expect(notification(page, "Ingreso registrado")).toContainText("(autorizada)");
      await expect(expected).toHaveCount(0);

      const row = page
        .getByRole("region", { name: /Dentro del condominio/ })
        .getByRole("listitem")
        .filter({ hasText: `${fullName} · ${unit.label}` });
      await expect(row).toContainText("Autorizada");
      await row.getByRole("button", { name: `Registrar salida de ${fullName}` }).click();
      await expect(notification(page, "Salida registrada")).toBeVisible();

      // * Pidió que no la llamen: se entera por la campana.
      await actAs(page, { unitId: unit.id });
      await page.goto("/notificaciones");
      await expect(page.getByRole("button", { name: new RegExp(`Llegó ${fullName}`) })).toBeVisible();
      await page.goto("/visitas/autorizadas");
      await expect(page.getByRole("article", { name: fullName })).toContainText("Entró:");
    },
  );

  test("la vivienda autoriza a una empresa, que entra en dos vehículos y queda en el registro", async ({
    page,
  }, testInfo) => {
    const mobile = testInfo.project.name === "mobile";
    const unit = demo.units[mobile ? 8 : 9];
    const company = mobile ? "Aires Movil" : "Aires Escritorio";
    const [first, second] = mobile ? ["GGHH11", "GGHH12"] : ["GGHH21", "GGHH22"];
    await actAs(page, { unitId: unit.id });
    await page.goto("/visitas/autorizadas");
    const form = page.locator("details", { has: page.getByRole("heading", { name: "Autorizar visita o empresa" }) });
    await expect(form).toBeVisible();
    if ((await form.getAttribute("open")) === null) await form.locator("summary").click();
    await page.getByRole("radio", { name: "Empresa" }).check();
    await page.getByLabel("Nombre de la empresa").fill(company);
    await page.getByLabel("Nombre del encargado").fill("Luis");
    await page.getByLabel("Apellido del encargado").fill("Rojas");
    await page.getByRole("checkbox", { name: /extranjero \(sin RUT/ }).check();
    await page.getByLabel("Pasaporte o documento del encargado").fill(`JEFE${mobile ? "MOV" : "ESC"}1`);
    await page.getByLabel(/^Patente \(/).fill(first);
    await page.getByRole("button", { name: "Otra patente" }).click();
    await page.getByLabel("Patente 2").fill(second);
    await page.getByRole("button", { name: "Autorizar empresa" }).click();
    await expect(notification(page, `${company} autorizada`)).toBeVisible();
    const card = page.getByRole("article", { name: company });
    await expect(card).toContainText("A cargo de Luis Rojas");
    await expect(card.getByText("Ver QR")).toHaveCount(0);

    // * El encargado, desde la lista; después otro conductor, por la patente del segundo vehículo.
    await actAs(page, { role: "concierge" });
    await page.goto("/visitas");
    await page.getByRole("button", { name: new RegExp(`${unit.label} · ${company}`) }).click();
    await expect(page.getByText(/Llama siempre a la casa/)).toBeVisible();
    await page.getByRole("radio", { name: "Afuera de la casa" }).check();
    await page.getByLabel("Patente", { exact: true }).fill(first);
    await page.getByRole("button", { name: "Registrar ingreso" }).click();
    await expect(notification(page, "Luis Rojas")).toContainText("(autorizada)");

    await page.getByRole("radio", { name: "Afuera de la casa" }).check();
    await page.getByLabel("Patente", { exact: true }).fill(second);
    await page.getByLabel("Patente", { exact: true }).blur();
    await expect(page.getByLabel(/^Empresa/)).toHaveValue(company);
    await page.getByLabel("Nombre", { exact: true }).fill("Pedro");
    await page.getByLabel("Apellido", { exact: true }).fill("Otro");
    await page.getByRole("checkbox", { name: /extranjero \(sin RUT/ }).check();
    await page.getByLabel("Pasaporte o documento").fill(`OTRO${mobile ? "MOV" : "ESC"}1`);
    await page.getByRole("button", { name: "Registrar ingreso" }).click();
    await expect(notification(page, "Pedro Otro")).toContainText("(autorizada)");

    const inside = page.getByRole("region", { name: /Dentro del condominio/ });
    await page.getByRole("searchbox", { name: /Buscar por patente/ }).fill(company);
    await expect(inside.getByRole("listitem")).toHaveCount(2);
    for (const person of ["Luis Rojas", "Pedro Otro"]) {
      await inside.getByRole("button", { name: `Registrar salida de ${person}` }).click();
      await expect(inside.getByRole("button", { name: `Registrar salida de ${person}` })).toHaveCount(0);
    }

    await actAs(page, { role: "admin" });
    await page.goto("/notificaciones");
    await expect(
      page.getByRole("button", { name: new RegExp(`${unit.label} autorizó a una empresa.*${company}`, "s") }),
    ).toBeVisible();
  });

  test("la vivienda anula una autorización y deja de estar en la lista de la caseta", async ({ page }, testInfo) => {
    const { unit, name } = fixtureFor(testInfo.project.name);
    const fullName = `${name} Anulada`;
    await actAs(page, { unitId: unit.id });
    await page.goto("/visitas/autorizadas");
    // * El formulario parte abierto solo con la lista vacía: depende de si el otro test ya autorizó a alguien.
    const form = page.locator("details", { has: page.getByRole("heading", { name: "Autorizar visita o empresa" }) });
    await expect(form).toBeVisible();
    if ((await form.getAttribute("open")) === null) await form.locator("summary").click();
    await page.getByLabel("Nombre", { exact: true }).fill(name);
    await page.getByLabel("Apellido", { exact: true }).fill("Anulada");
    await page.getByRole("checkbox", { name: /extranjero \(sin RUT/ }).check();
    await page.getByLabel("Pasaporte o documento").fill(`ANULA${name.toUpperCase().slice(0, 4)}1`);
    await page.getByRole("button", { name: "Autorizar visita", exact: true }).click();
    const card = page.getByRole("article", { name: fullName });
    await card.getByRole("button", { name: `Opciones de ${fullName}` }).click();
    await page.getByRole("button", { name: "Anular autorización" }).click();
    await page.getByRole("button", { name: "Anular autorización" }).last().click();
    await expect(notification(page, `Autorización de ${fullName} anulada`)).toBeVisible();
    await expect(card).toHaveCount(0);

    await actAs(page, { role: "concierge" });
    await page.goto("/visitas");
    await expect(page.getByRole("button", { name: "Registrar ingreso" })).toBeVisible();
    await expect(page.getByRole("button", { name: new RegExp(fullName) })).toHaveCount(0);
  });
});
