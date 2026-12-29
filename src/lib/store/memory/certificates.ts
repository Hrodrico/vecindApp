import type { IssuedCertificate } from "@/types/content";
import { certificateReady, MAX_CERTIFICATES_PER_DAY } from "@/lib/certificates";
import { formatDocument } from "@/lib/rut";
import { localDate } from "@/lib/datetime";
import type { CertificatesStore } from "@/lib/store/types";
import type { CertificateStore } from "./state-types";
import { config } from "./demo-data";
import { store } from "./state";
import { notifyPeople, peopleWithRole } from "./helpers";
import { peopleStore } from "./people";

/** La sección "Certificado en PDF" encendida, como certificate_pdf_enabled() en la base. */
const certificatePdfEnabled = () =>
  store.enabledToggles.includes("residenceCertificatePdf") &&
  !store.disabledToggles.some((key) => key === "maintenance" || key === "residenceCertificate");

/** Un certificado del registro, sin quién lo pidió (como en la base, que entrega solo su nombre). */
const issuedView = (certificate: CertificateStore["issued"][number]): IssuedCertificate => ({
  id: certificate.id,
  folio: certificate.folio,
  code: certificate.code,
  unitLabel: certificate.unitLabel,
  people: certificate.people.map((person) => ({ ...person })),
  purpose: certificate.purpose,
  requestedBy: certificate.requestedBy,
  issuedAt: certificate.issuedAt,
  expiresAt: certificate.expiresAt,
});

/** Certificado de residencia. */
export const certificatesStore: CertificatesStore = {
  async getCertificateIssuer() {
    return store.certificates.issuer && { ...store.certificates.issuer };
  },

  async setCertificateIssuer(issuer) {
    store.certificates.issuer = { ...issuer };
    return { ok: true };
  },

  async getCertificateSignature() {
    return store.certificates.signature && { ...store.certificates.signature };
  },

  async setCertificateSignature(signature) {
    store.certificates.signature = signature && { ...signature };
    return { ok: true };
  },

  async getCertificateLogo() {
    return store.certificates.logo && { ...store.certificates.logo };
  },

  async setCertificateLogo(logo) {
    store.certificates.logo = logo && { ...logo };
    return { ok: true };
  },

  // * Repite issue_residence_certificate(): la sección encendida, personas de la vivienda, datos y firma cargados.
  async issueResidenceCertificate({ unitId, personIds, purpose, requesterId }) {
    const { issuer, signature, logo } = store.certificates;
    if (!certificatePdfEnabled()) return { ok: false, message: "El certificado en PDF está desactivado." };
    const requester = store.people.find((person) => person.id === requesterId && person.active);
    if (!requester?.memberships.some((m) => m.unitId === unitId))
      return { ok: false, message: "Solo se emite para tu propia vivienda." };
    const household = await peopleStore.getHousehold(unitId);
    const people = household.filter((person) => personIds.includes(person.id));
    if (!people.length || people.length !== new Set(personIds).size)
      return { ok: false, message: "Elige personas de tu vivienda." };
    if (!issuer || !signature || !certificateReady(issuer, signature))
      return { ok: false, message: "La administración aún no completa los datos del certificado." };
    const unit = store.units.find((candidate) => candidate.id === unitId);
    const issuedAt = new Date();
    const today = localDate(issuedAt, config.timeZone);
    const issuedToday = store.certificates.issued.filter(
      (certificate) =>
        certificate.unitId === unitId && localDate(new Date(certificate.issuedAt), config.timeZone) === today,
    );
    if (issuedToday.length >= MAX_CERTIFICATES_PER_DAY)
      return {
        ok: false,
        message: `Tu vivienda ya emitió ${MAX_CERTIFICATES_PER_DAY} certificados hoy, el máximo por día. Puedes volver a descargar los vigentes.`,
      };
    const certificate = {
      id: crypto.randomUUID(),
      folio: store.certificates.nextFolio++,
      code: crypto.randomUUID().replaceAll("-", ""),
      unitLabel: unit?.label ?? "",
      people: people.map((person) => ({ name: person.name, document: formatDocument(person) ?? null })),
      purpose: purpose?.trim() || null,
      requestedBy: requester.name,
      requesterId,
      unitId,
      issuedAt: issuedAt.toISOString(),
      expiresAt: new Date(issuedAt.getTime() + issuer.validityDays * 86_400_000).toISOString(),
    };
    store.certificates.issued.push(certificate);
    notifyPeople(
      peopleWithRole("admin"),
      {
        kind: "certificate-issued",
        certificateId: certificate.id,
        folio: certificate.folio,
        unitLabel: certificate.unitLabel,
      },
      requesterId,
    );
    return {
      ok: true,
      document: {
        ...issuedView(certificate),
        communityName: config.name,
        issuer: { ...issuer },
        signature: { ...signature },
        logo: logo && { ...logo },
      },
    };
  },

  async verifyResidenceCertificate(code) {
    const certificate = store.certificates.issued.find((candidate) => candidate.code === code.trim().toLowerCase());
    if (!certificate) return null;
    const { folio, unitLabel, people, issuedAt, expiresAt } = certificate;
    return { folio, communityName: config.name, unitLabel, names: people.map((p) => p.name), issuedAt, expiresAt };
  },

  // * Repite unit_residence_certificates(): de la vivienda, vigentes y con la sección encendida. ! La demo no guarda
  // * desde cuándo vive cada persona, así que no repite can_see_certificate().
  async getUnitCertificates(unitId) {
    if (!certificatePdfEnabled()) return [];
    const now = Date.now();
    return store.certificates.issued
      .filter((certificate) => certificate.unitId === unitId && Date.parse(certificate.expiresAt) > now)
      .toSorted((a, b) => b.folio - a.folio)
      .map(({ id, folio, unitLabel, people, purpose, issuedAt, expiresAt }) => ({
        id,
        folio,
        unitLabel,
        people,
        purpose,
        issuedAt,
        expiresAt,
      }));
  },

  // * Repite residence_certificate_document(): de su vivienda, vigente, sin folio nuevo ni aviso.
  async getCertificateDocument(certificateId, personId) {
    if (!certificatePdfEnabled()) return { ok: false, message: "El certificado en PDF está desactivado." };
    const certificate = store.certificates.issued.find((candidate) => candidate.id === certificateId);
    const person = store.people.find((candidate) => candidate.id === personId && candidate.active);
    if (!certificate || !person?.memberships.some((m) => m.unitId === certificate.unitId))
      return { ok: false, message: "Ese certificado no es de tu vivienda." };
    if (Date.parse(certificate.expiresAt) <= Date.now())
      return { ok: false, message: "Ese certificado ya venció: descarga uno nuevo." };
    const { issuer, signature, logo } = store.certificates;
    if (!issuer || !signature)
      return { ok: false, message: "La administración aún no completa los datos del certificado." };
    return {
      ok: true,
      document: {
        ...issuedView(certificate),
        communityName: config.name,
        issuer: { ...issuer },
        signature: { ...signature },
        logo: logo && { ...logo },
      },
    };
  },

  async getIssuedCertificates(limit) {
    return store.certificates.issued
      .toSorted((a, b) => b.folio - a.folio)
      .slice(0, limit)
      .map(issuedView);
  },
};
