import { expect, test } from "@playwright/test";
import { backend, CRITICAL, MAILPIT_URL } from "./env";
import { actAs } from "./session";
import { config, demo, goToSection, notification } from "./site";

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

test.describe("certificado de residencia", () => {
  test.skip(!config.modules.maintenance || !config.features.residenceCertificate, "El condominio no lo usa.");

  test(
    "un vecino lo pide para otra persona de su vivienda y le llega a la administración",
    { tag: CRITICAL },
    async ({ page }, testInfo) => {
      const unitId = households[testInfo.project.name === "mobile" ? 0 : 1];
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
      await page.getByRole("button", { name: "Enviar solicitud" }).click();

      if (backend === "demo") {
        await expect(page.getByText("En el modo demo no se envían correos")).toBeVisible();
        return;
      }
      // * El correo del comité es el de su grupo en el directorio.
      const committee = config.features.requestsCommitteeCopy
        ? demo.directory.groups.find((group) => group.id === "committee")?.email
        : undefined;
      const copy = committee ? " con copia al comité" : "";
      await expect(notification(page, `Solicitud enviada a la administración${copy}`)).toBeVisible();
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

  test("los enlaces antiguos de mantención llevan a Solicitudes", async ({ page }) => {
    await actAs(page, { role: "resident", unitId: demo.units[0].id });
    await page.goto("/mantencion");
    await expect(page).toHaveURL(/\/solicitudes\/mantencion$/);
    await expect(page.getByRole("heading", { level: 1, name: "Mantención" })).toBeVisible();
  });
});
