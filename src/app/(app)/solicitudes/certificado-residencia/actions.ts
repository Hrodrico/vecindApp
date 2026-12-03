"use server";

import { site } from "@/lib/site";
import { certificateRequestText, parseCertificateRequest } from "@/lib/certificates";
import { demoMode } from "@/lib/demo-mode";
import {
  getAdministrationEmails,
  getCommitteeEmail,
  getEnabledFeatures,
  getEnabledModules,
  getHousehold,
} from "@/lib/data";
import { sendEmail } from "@/lib/email";
import { residenceCertificateEmail } from "@/lib/notifications";
import { getSession } from "@/lib/session";
import type { ActionResult } from "@/components/ui/action-result";

/**
 * Pide el certificado de residencia: arma el texto con la plantilla del condominio y los datos de la
 * vivienda, y lo envía a la administración (con copia al correo del comité si "Copia al comité" está encendida). La respuesta
 * le llega a quien lo pidió (Reply-To). No se guarda en la base: eso vendrá con el PDF.
 */
export async function requestResidenceCertificateAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const [session, modules, features] = await Promise.all([getSession(), getEnabledModules(), getEnabledFeatures()]);
  if (!modules.maintenance || !features.residenceCertificate)
    return { status: "error", message: "El certificado de residencia está desactivado por la administración." };
  const { resident, unit } = session;
  if (!unit) return { status: "error", message: "El certificado se pide para una vivienda: tu perfil no tiene una." };

  // * Solo personas de la vivienda activa (con Supabase, unit_household() lo vuelve a exigir).
  const household = await getHousehold(unit.id);
  const parsed = parseCertificateRequest(
    { personIds: formData.getAll("personIds").map(String), purpose: String(formData.get("purpose") ?? "") },
    household,
  );
  if (!parsed.ok) return { status: "error", message: parsed.message };

  const rules = site.residenceCertificate;
  const body = certificateRequestText(
    rules.template,
    {
      communityName: site.name,
      unitLabel: unit.label,
      people: parsed.people,
      purpose: parsed.purpose,
      requesterName: resident.name,
      date: new Date(),
    },
    site.locale,
    site.timeZone,
  );
  const [to, committeeEmail] = await Promise.all([getAdministrationEmails(), getCommitteeEmail()]);
  if (!to.length)
    return { status: "error", message: "La administración no tiene un correo en la app: escríbele directamente." };
  const cc = features.requestsCommitteeCopy && committeeEmail ? [committeeEmail] : [];
  const sent = await sendEmail(
    to,
    residenceCertificateEmail({ communityName: site.name, unitLabel: unit.label, body }),
    {
      cc,
      replyTo: resident.email,
    },
  );

  if (sent === "sent") {
    const copy = cc.length ? " con copia al comité" : "";
    return {
      status: "success",
      message: `Solicitud enviada a la administración${copy}. Te responderán a ${resident.email ?? "tu correo"}.`,
    };
  }
  return {
    status: "error",
    message: demoMode
      ? "En el modo demo no se envían correos: la solicitud no se envió."
      : "No se pudo enviar la solicitud. Inténtalo más tarde o escríbele a la administración.",
  };
}
