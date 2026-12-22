import { expect, test, type Page } from "@playwright/test";
import { backend, CRITICAL, MAILPIT_URL } from "./env";
import { actAs } from "./session";
import { config, demo, goToSection, notification, openSections } from "./site";

/** Casas del demo con dos personas (cónyuges): cada proyecto usa la suya. */
const households = [...new Set(demo.residents.map((r) => r.unitId).filter(Boolean))].filter(
  (unitId) => demo.residents.filter((r) => r.unitId === unitId).length > 1,
) as string[];

type MailpitMessage = { Subject: string; Text: string; Cc: { Address: string }[]; ReplyTo: { Address: string }[] };

/** Último correo de certificado que recibió la administración para esa vivienda (Mailpit, Supabase local). */
async function certificateEmail(unitLabel: string): Promise<MailpitMessage | null> {
  const admin = demo.residents.find((r) => r.role === "admin")?.email ?? "";
  const query = `to:"${admin}" subject:"certificado de residencia · ${unitLabel}"`;
  const search = (await (await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(query)}`)).json()) as {
    messages: { ID: string }[];
  };
  const [latest] = search.messages;
  if (!latest) return null;
  return (await (await fetch(`${MAILPIT_URL}/api/v1/message/${latest.ID}`)).json()) as MailpitMessage;
}

/** Abre una tarjeta de la página del certificado si está cerrada. */
async function openCard(page: Page, title: string) {
  const details = page.locator("details").filter({ has: page.getByRole("heading", { name: title }) });
  if ((await details.getAttribute("open")) === null) await details.locator("summary").click();
  await expect(details).toHaveAttribute("open", "");
}

/** Enciende o apaga "Certificado en PDF" como la administración. */
async function setPdf(page: Page, on: boolean) {
  await actAs(page, { role: "admin" });
  await page.goto("/administracion");
  await openSections(page, config.labels.maintenance);
  const toggle = page.getByRole("switch", { name: "Certificado en PDF" });
  if ((await toggle.getAttribute("aria-checked")) !== String(on)) await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", String(on));
}

test.describe("certificado de residencia", () => {
  test.skip(!config.modules.maintenance || !config.features.residenceCertificate, "El condominio no lo usa.");
  /**
   * * El correo y el PDF son una vía o la otra según el mismo interruptor, que en el modo demo comparten
   * * los proyectos: van en orden y en un solo proyecto (el PDF lo enciende y al final lo apaga).
   */
  test.describe.configure({ mode: "serial" });

  test(
    "un vecino lo pide para otra persona de su vivienda y le llega a la administración",
    { tag: CRITICAL },
    async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "mobile", "Comparte el interruptor del PDF: un solo proyecto.");
      const unitId = households[0];
      const unit = demo.units.find((u) => u.id === unitId);
      const [self, other] = demo.residents.filter((r) => r.unitId === unitId);
      expect(unit && self && other, "demo.ts necesita casas con dos personas").toBeTruthy();

      await actAs(page, { role: "resident", unitId });
      await page.goto("/");
      await goToSection(page, config.labels.maintenance);
      await page.getByRole("link", { name: /Certificado de residencia/ }).click();

      // * Parte marcado quien lo pide; lo cambia por la otra persona de la casa y agrega el motivo.
      await expect(page.getByRole("checkbox", { name: new RegExp(self.name) })).toBeChecked();
      await page.getByRole("checkbox", { name: new RegExp(self.name) }).uncheck();
      await page.getByRole("checkbox", { name: new RegExp(other.name) }).check();
      await page.getByLabel(/¿Para qué lo necesitas\?/).fill("Registro Social de Hogares");
      const preview = page.getByRole("region", { name: "Así le llegará a la administración" });
      await expect(preview).toContainText(`${unit?.label}`);
      await expect(preview).toContainText(other.name);
      await expect(page.getByRole("button", { name: "Descargar PDF" })).toHaveCount(0);
      await page.getByRole("button", { name: "Enviar solicitud" }).click();

      if (backend === "demo") {
        await expect(page.getByText("En el modo demo no se envían correos")).toBeVisible();
        return;
      }
      // * El correo del comité es el de su grupo en el directorio.
      const committee = config.features.requestsCommitteeCopy
        ? demo.directory.groups.find((group) => group.id === "committee")?.email
        : undefined;
      await expect(notification(page, "Certificado pedido")).toBeVisible();
      // * El correo real (Mailpit): ya escrito, con copia al comité y la respuesta a quien lo pidió.
      let email: MailpitMessage | null = null;
      await expect.poll(async () => (email = await certificateEmail(unit?.label ?? ""))).not.toBeNull();
      const sent = email as unknown as MailpitMessage;
      expect(sent.Text).toContain(other.name);
      expect(sent.Text).toContain("Registro Social de Hogares");
      if (committee) expect(sent.Cc.map((cc) => cc.Address)).toContain(committee);
      expect(sent.ReplyTo.map((to) => to.Address)).toContain(self.email);
    },
  );

  test("la administración carga los datos y la firma, y el vecino descarga el PDF", async ({ page }, testInfo) => {
    test.skip(!config.features.residenceCertificatePdf, "El condominio no tiene el certificado en PDF.");
    test.skip(backend !== "demo", "Solo en el modo demo: no es un flujo crítico.");
    test.skip(testInfo.project.name !== "mobile", "Comparte el interruptor del PDF: un solo proyecto.");
    const unitId = households[0];
    const unit = demo.units.find((u) => u.id === unitId);
    expect(unit, "demo.ts necesita casas con dos personas").toBeTruthy();

    // * Datos ficticios del emisor y la firma de prueba.
    await actAs(page, { role: "admin" });
    await page.goto("/administracion/certificado");
    // * Completa, la tarjeta parte cerrada (una ejecución anterior pudo guardarla).
    await openCard(page, "Datos del PDF");
    await page.getByLabel("Nombre", { exact: true }).fill("Administradora Demo SpA");
    await page.getByLabel("RUT de la empresa").fill("76.123.456-0");
    await page.getByLabel("Representante legal", { exact: true }).fill("Rosa Demo");
    await page.getByLabel("RUT del representante legal").fill("12.345.678-5");
    await page.getByLabel("RUT de la comunidad").fill("53.000.000-1");
    await page.getByLabel("Dirección del condominio").fill("Calle Ficticia 123");
    await page.getByLabel("Comuna").fill("Comuna Demo");
    // * La firma y el logo se eligen en el mismo formulario y se guardan con un solo botón.
    await page
      .getByLabel(/Elegir imagen de la firma|Cambiar la firma/)
      .setInputFiles("e2e/fixtures/firma-ficticia.png");
    await expect(page.getByRole("img", { name: "Firma elegida, aún sin guardar" })).toBeVisible();
    await page.getByLabel(/Elegir imagen del logo|Cambiar el logo/).setInputFiles("e2e/fixtures/logo-ficticio.png");
    await expect(page.getByRole("img", { name: "Logo elegido, aún sin guardar" })).toBeVisible();
    await page.getByRole("button", { name: "Guardar datos del certificado" }).click();
    await expect(notification(page, "Datos del certificado guardados")).toBeVisible();
    await expect(page.getByText("Administradora Demo SpA · vale 20 días · firma y logo cargados.")).toBeVisible();

    // * Enciende la sección (parte apagada).
    await setPdf(page, true);

    // * El vecino lo descarga al instante, sin la opción del correo.
    await actAs(page, { role: "resident", unitId });
    await page.goto("/solicitudes/certificado-residencia");
    await expect(page.getByRole("region", { name: "Así le llegará a la administración" })).toHaveCount(0);
    await page.getByLabel(/¿Para qué lo necesitas\?/).fill("Beca");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Descargar PDF" }).click();
    expect((await download).suggestedFilename()).toMatch(/^certificado-residencia-folio-\d+\.pdf$/);
    await expect(notification(page, /Certificado folio \d+ descargado/)).toBeVisible();
    const fileName = (await download).suggestedFilename();

    // * Lo descarga otra vez (ej: en otro equipo): el mismo folio, sin emitir uno nuevo.
    const folio = fileName.match(/folio-(\d+)/)?.[1];
    await page.reload();
    const vigentes = page.getByRole("list", { name: "Certificados vigentes de tu vivienda" });
    await expect(vigentes.getByText(`Folio ${folio}`, { exact: true })).toBeVisible();
    const again = page.waitForEvent("download");
    await vigentes.getByRole("button", { name: `Descargar el folio ${folio}` }).click();
    expect((await again).suggestedFilename()).toBe(fileName);

    // * Queda en el registro de la administración, que lo busca por vivienda en la misma página.
    await expect(page.getByRole("heading", { name: "Certificados emitidos" })).toHaveCount(0);
    await actAs(page, { role: "admin" });
    await page.goto("/solicitudes/certificado-residencia");
    await page.getByLabel("Buscar por vivienda, nombre o motivo").fill(unit?.label ?? "");
    await expect(page.getByText(new RegExp(`^Folio \\d+ · ${unit?.label}$`)).first()).toBeVisible();

    // * Apagado, vuelve el correo.
    await setPdf(page, false);
  });

  test("la verificación pública no encuentra un código que no existe", async ({ page }) => {
    test.skip(!config.features.residenceCertificatePdf, "El condominio no tiene el certificado en PDF.");
    await page.goto("/certificado/ffffffffffffffffffffffffffffffff");
    await expect(page.getByRole("heading", { level: 1, name: "Certificado de residencia" })).toBeVisible();
    await expect(page.getByText("No encontramos este certificado")).toBeVisible();
  });

  test("los enlaces antiguos de mantención llevan a Solicitudes", async ({ page }) => {
    await actAs(page, { role: "resident", unitId: demo.units[0].id });
    await page.goto("/mantencion");
    await expect(page).toHaveURL(/\/solicitudes\/mantencion$/);
    await expect(page.getByRole("heading", { level: 1, name: "Mantención" })).toBeVisible();
  });
});
