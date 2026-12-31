"use server";

import { refresh } from "next/cache";
import { site } from "@/lib/site";
import {
  certificateFileName,
  certificateRequestText,
  type CertificateDownload,
  certificateVerifyHref,
  parseCertificateRequest,
} from "@/lib/certificates";
import { certificatePdf } from "@/lib/certificate-pdf";
import { communitySymbols } from "@/lib/certificate-symbol";
import { requestRelyingParty } from "@/lib/concierge-passkeys";
import { demoMode } from "@/lib/demo-mode";
import {
  getAdministrationEmails,
  getCommitteeEmail,
  getCertificateDocument,
  getEnabledFeatures,
  getHousehold,
  issueResidenceCertificate,
} from "@/lib/data";
import { sendEmail } from "@/lib/email";
import { residenceCertificateEmail } from "@/lib/notifications";
import { getSession, getVisibleModules } from "@/lib/session";
import type { ActionResult } from "@/components/ui/action-result";
import type { CertificateDocument } from "@/types/content";

/**
 * Pide el certificado de residencia: arma el texto con la plantilla del condominio y los datos de la
 * vivienda, y lo envía a la administración (con copia al correo del comité si "Copia al comité" está encendida). La respuesta
 * le llega a quien lo pidió (Reply-To). No se guarda en la base.
 */
export async function requestResidenceCertificateAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const [session, modules, features] = await Promise.all([getSession(), getVisibleModules(), getEnabledFeatures()]);
  if (!modules.maintenance || !features.residenceCertificate)
    return { status: "error", message: "El certificado de residencia está desactivado por la administración." };
  // * Es una vía o la otra: con el PDF encendido se descarga, no se pide por correo.
  if (features.residenceCertificatePdf)
    return { status: "error", message: "El certificado se descarga en PDF desde esta página." };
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
    return {
      status: "success",
      message: `Certificado pedido: te responderán a ${resident.email ?? "tu correo"}.`,
    };
  }
  return {
    status: "error",
    message: demoMode
      ? "En el modo demo no se envían correos: la solicitud no se envió."
      : "No se pudo enviar la solicitud. Inténtalo más tarde o escríbele a la administración.",
  };
}

/**
 * Emite el certificado en PDF (sección "Certificado en PDF"): la base toma el folio, lo registra y avisa a la
 * administración; aquí se arma el PDF con la firma y el QR a la verificación pública.
 */
export async function downloadResidenceCertificateAction(formData: FormData): Promise<CertificateDownload> {
  const [session, modules, features] = await Promise.all([getSession(), getVisibleModules(), getEnabledFeatures()]);
  if (!modules.maintenance || !features.residenceCertificate || !features.residenceCertificatePdf)
    return { status: "error", message: "El certificado en PDF está desactivado por la administración." };
  const { resident, unit } = session;
  if (!unit) return { status: "error", message: "El certificado se emite para una vivienda: tu perfil no tiene una." };

  const household = await getHousehold(unit.id);
  const parsed = parseCertificateRequest(
    { personIds: formData.getAll("personIds").map(String), purpose: String(formData.get("purpose") ?? "") },
    household,
  );
  if (!parsed.ok) return { status: "error", message: parsed.message };

  const issued = await issueResidenceCertificate({
    unitId: unit.id,
    personIds: parsed.people.map((person) => person.id),
    purpose: parsed.purpose,
    requesterId: resident.id,
  });
  if (!issued.ok) return { status: "error", message: issued.message };
  // * El nuevo aparece en "Certificados vigentes" de la vivienda.
  refresh();
  return pdfDownload(issued.document);
}

/**
 * Vuelve a descargar un certificado vigente de la vivienda (ej: lo bajó en el celular y lo necesita en el
 * computador): el mismo PDF, con su folio, su QR y su vigencia; la base no toma otro folio ni avisa de nuevo.
 */
export async function redownloadResidenceCertificateAction(formData: FormData): Promise<CertificateDownload> {
  const [session, modules, features] = await Promise.all([getSession(), getVisibleModules(), getEnabledFeatures()]);
  if (!modules.maintenance || !features.residenceCertificate || !features.residenceCertificatePdf)
    return { status: "error", message: "El certificado en PDF está desactivado por la administración." };
  if (!session.unit) return { status: "error", message: "El certificado es de una vivienda: tu perfil no tiene una." };
  const found = await getCertificateDocument(String(formData.get("certificateId") ?? ""), session.resident.id);
  if (!found.ok) return { status: "error", message: found.message };
  return pdfDownload(found.document);
}

/** Arma el PDF con el símbolo del condominio y el QR a la verificación pública. */
async function pdfDownload(document: CertificateDocument): Promise<CertificateDownload> {
  const { origin } = await requestRelyingParty();
  const symbols = await communitySymbols(origin, site.branding.mark, site.theme.primary);
  const bytes = await certificatePdf({
    document,
    rules: site.residenceCertificate,
    communityKind: site.kind,
    verifyUrl: `${origin}${certificateVerifyHref(document.code)}`,
    symbol: symbols?.primary,
    qrLogo: symbols && { image: symbols.white, color: site.theme.primary },
    locale: site.locale,
    timeZone: site.timeZone,
  });
  return {
    status: "success",
    message: `Certificado folio ${document.folio} descargado`,
    fileName: certificateFileName(document.folio),
    base64: Buffer.from(bytes).toString("base64"),
  };
}
