import type {
  CertificateDocument,
  CertificateIssuer,
  CertificatePerson,
  CertificateImage,
  HouseholdMember,
} from "@/types/content";
import type { ResidenceCertificateRules } from "@/types/site";
import { formatDocument, formatRut, normalizeRut } from "@/lib/rut";

/**
 * Certificado de residencia: reglas puras para armar la solicitud que se envía a la administración por correo y,
 * con la sección `residenceCertificatePdf`, el texto del PDF que el vecino descarga.
 */

export type CertificateRequest = {
  communityName: string;
  unitLabel: string;
  people: HouseholdMember[];
  purpose?: string;
  requesterName: string;
  date: Date;
};

export const MAX_PURPOSE = 200;
/** Certificados que emite cada vivienda por día. ! La base repite el número en issue_residence_certificate(). */
export const MAX_CERTIFICATES_PER_DAY = 5;

/** "María Soto González, RUT 17.515.782-4" (o su documento; si no tiene, se indica). */
export function personLine(person: HouseholdMember): string {
  return `${person.name}, ${formatDocument(person) ?? "sin RUT registrado"}`;
}

/** Fecha larga en la zona del condominio, ej: "27 de mayo de 2026". */
export function longDate(date: Date, locale: string, timeZone: string): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone }).format(date);
}

/** Completa una plantilla ({vivienda}, {personas}…) y la separa en párrafos; uno vacío (ej: sin motivo) se quita. */
function fillTemplate(template: string, values: Record<string, string>): string[] {
  return template
    .replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match)
    .split(/\n{2,}/)
    .filter((paragraph) => paragraph.trim());
}

/** Completa la plantilla del correo de la config. */
export function certificateRequestText(
  template: string,
  request: CertificateRequest,
  locale: string,
  timeZone: string,
): string {
  return fillTemplate(template, {
    condominio: request.communityName,
    vivienda: request.unitLabel,
    personas: request.people.map((person) => `- ${personLine(person)}`).join("\n"),
    motivo: request.purpose ? `Lo necesito para: ${request.purpose}.` : "",
    solicitante: request.requesterName,
    fecha: longDate(request.date, locale, timeZone),
  }).join("\n\n");
}

/** Cómo queda cada persona en el certificado: lo que la base copió al emitirlo. */
export function certificatePersonLine(person: CertificatePerson): string {
  return person.document ? `${person.name}, ${person.document}` : `${person.name}, sin RUT registrado`;
}

/** Los párrafos del PDF con los datos del emisor; las personas, una por línea. */
export function certificateDocumentText(
  rules: Pick<ResidenceCertificateRules, "document" | "purposeLine" | "noPurposeLine">,
  document: Pick<CertificateDocument, "communityName" | "issuer" | "unitLabel" | "people" | "purpose" | "issuedAt">,
  locale: string,
  timeZone: string,
): string[] {
  const { issuer } = document;
  return fillTemplate(rules.document, {
    empresa: issuer.companyName,
    rutEmpresa: displayRut(issuer.companyRut),
    representante: issuer.representativeName,
    rutRepresentante: displayRut(issuer.representativeRut),
    condominio: document.communityName,
    rutCondominio: displayRut(issuer.communityRut),
    direccion: issuer.address,
    comuna: issuer.commune,
    personas: document.people.map(certificatePersonLine).join("\n"),
    reside: document.people.length > 1 ? "Residen" : "Reside",
    vive: document.people.length > 1 ? "viven" : "vive",
    vivienda: document.unitLabel,
    motivo: document.purpose ? rules.purposeLine.replace("{motivo}", document.purpose) : rules.noPurposeLine,
    fecha: longDate(new Date(document.issuedAt), locale, timeZone),
  });
}

/** Un párrafo del certificado entre asteriscos va en negrita: el texto sin ellos y si lo es. */
export function boldParagraph(paragraph: string): { text: string; bold: boolean } {
  const match = /^\*([^]*\S)\*$/.exec(paragraph.trim());
  return match ? { text: match[1].trim(), bold: true } : { text: paragraph, bold: false };
}

/** El base64 sin espacios ni saltos de línea (Postgres los agrega cada 76 caracteres). */
export const compactBase64 = (value: string) => value.replace(/\s+/g, "");

/** Un RUT guardado ("76123456-7") con puntos; si no calza, tal cual. */
export function displayRut(rut: string): string {
  return normalizeRut(rut) ? formatRut(normalizeRut(rut) as string) : rut;
}

/** Resultado de la descarga: el PDF en base64, que el navegador guarda como archivo. */
export type CertificateDownload =
  { status: "error"; message: string } | { status: "success"; message: string; fileName: string; base64: string };

/** La página pública que abre el QR del certificado. */
export const CERTIFICATE_VERIFY_PATH = "/certificado";
export const certificateVerifyHref = (code: string) => `${CERTIFICATE_VERIFY_PATH}/${code}`;

/** El código del QR: 32 caracteres hexadecimales (la base lo genera al azar). */
export const isCertificateCode = (code: string) => /^[0-9a-f]{32}$/.test(code);

/** Nombre del archivo que se descarga: "certificado-residencia-folio-12.pdf". */
export const certificateFileName = (folio: number) => `certificado-residencia-folio-${folio}.pdf`;

/** Sigue vigente si aún no pasa su fecha de término. */
export const certificateValid = (expiresAt: string, now: Date) => new Date(expiresAt).getTime() > now.getTime();

export const MIN_VALIDITY_DAYS = 1;
export const MAX_VALIDITY_DAYS = 90;
export const DEFAULT_VALIDITY_DAYS = 20;

/** Lo que trae cada campo del emisor y su largo máximo (la base repite los máximos). */
export const issuerFields = {
  companyName: { label: "Empresa administradora", max: 120 },
  companyRut: { label: "RUT de la empresa", max: 20 },
  representativeName: { label: "Representante legal", max: 120 },
  representativeRut: { label: "RUT del representante legal", max: 20 },
  communityRut: { label: "RUT de la comunidad", max: 20 },
  address: { label: "Dirección del condominio", max: 200 },
  commune: { label: "Comuna", max: 80 },
} as const satisfies Partial<Record<keyof CertificateIssuer, { label: string; max: number }>>;

type IssuerField = keyof typeof issuerFields;
const rutFields: IssuerField[] = ["companyRut", "representativeRut", "communityRut"];

/** Valida los datos del emisor. Todos son obligatorios: sin ellos el PDF no se emite. */
export function parseCertificateIssuer(
  read: (field: IssuerField | "validityDays") => string,
): { ok: true; issuer: CertificateIssuer } | { ok: false; message: string } {
  const values = {} as Record<IssuerField, string>;
  for (const [field, { label, max }] of Object.entries(issuerFields) as [
    IssuerField,
    { label: string; max: number },
  ][]) {
    const value = read(field).trim().replace(/\s+/g, " ");
    if (!value) return { ok: false, message: `Falta "${label}".` };
    if (value.length > max) return { ok: false, message: `"${label}" admite hasta ${max} caracteres.` };
    if (rutFields.includes(field)) {
      const rut = normalizeRut(value);
      if (!rut) return { ok: false, message: `"${label}" no es válido. Revisa el número y el dígito verificador.` };
      values[field] = rut;
    } else values[field] = value;
  }
  const validityDays = Number(read("validityDays"));
  if (!Number.isInteger(validityDays) || validityDays < MIN_VALIDITY_DAYS || validityDays > MAX_VALIDITY_DAYS)
    return { ok: false, message: `La vigencia va de ${MIN_VALIDITY_DAYS} a ${MAX_VALIDITY_DAYS} días.` };
  return { ok: true, issuer: { ...values, validityDays } };
}

/** Los datos del emisor están todos. */
export function issuerComplete(issuer: CertificateIssuer | null): issuer is CertificateIssuer {
  return Boolean(issuer && (Object.keys(issuerFields) as IssuerField[]).every((field) => issuer[field].trim()));
}

/** El PDF se puede emitir: datos completos y la firma cargada. */
export function certificateReady(issuer: CertificateIssuer | null, signature: CertificateImage | null): boolean {
  return Boolean(signature) && issuerComplete(issuer);
}

/** La firma y el logo pesan poco: son imágenes chicas, achicadas en el navegador antes de subirlas. */
export const MAX_CERTIFICATE_IMAGE_BYTES = 300_000;
/** Ancho máximo de la firma y del logo: el navegador los achica a esto antes de subirlos. */
export const SIGNATURE_MAX_WIDTH = 900;
export const LOGO_MAX_WIDTH = 600;

/** Los textos del formulario de cada imagen (`CertificateImageForm`). */
export const SIGNATURE_TEXTS = {
  legend: "Firma del representante legal",
  choose: "Elegir imagen de la firma",
  change: "Cambiar la firma",
  savedAlt: "Firma guardada",
  chosenAlt: "Firma elegida, aún sin guardar",
  chosenCaption: "Así quedará en el PDF: se guarda con el resto de los datos.",
  hint: "Una foto o un escaneo de la firma sobre papel blanco, recortada. Se guarda en la base de la app, nunca en un archivo aparte.",
};

export const LOGO_TEXTS = {
  legend: "Logo de la administración (opcional)",
  choose: "Elegir imagen del logo",
  change: "Cambiar el logo",
  remove: "Quitar logo",
  removed: "El logo se quitará al guardar: el certificado sale igual, sin él.",
  savedAlt: "Logo guardado",
  chosenAlt: "Logo elegido, aún sin guardar",
  chosenCaption: "Así quedará en el PDF: se guarda con el resto de los datos.",
  hint: "El logo de la empresa administradora, en PNG (mejor con fondo transparente) o JPG. Va arriba a la derecha del PDF.",
};

/**
 * Lee una imagen del certificado en PNG (firma o logo): revisa la firma del formato y el tamaño en la cabecera (IHDR). Null si no es un PNG
 * o pesa de más. Se valida por el contenido, nunca por el nombre ni el tipo que dice el navegador.
 */
export function readCertificatePng(bytes: Uint8Array): { width: number; height: number } | null {
  const magic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 33 || bytes.length > MAX_CERTIFICATE_IMAGE_BYTES) return null;
  if (magic.some((byte, index) => bytes[index] !== byte)) return null;
  // * El primer bloque es IHDR: largo (4), tipo (4), ancho (4) y alto (4).
  if (new TextDecoder("latin1").decode(bytes.subarray(12, 16)) !== "IHDR") return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  if (!width || !height || width > 4000 || height > 4000) return null;
  return { width, height };
}

/** Valida lo que llega del formulario: personas de la vivienda (al menos una) y el motivo opcional. */
export function parseCertificateRequest(
  input: { personIds: string[]; purpose: string },
  household: HouseholdMember[],
): { ok: true; people: HouseholdMember[]; purpose?: string } | { ok: false; message: string } {
  const people = household.filter((person) => input.personIds.includes(person.id));
  if (!people.length) return { ok: false, message: "Elige para quién es el certificado." };
  if (people.length !== new Set(input.personIds).size)
    return { ok: false, message: "Solo puedes pedirlo para personas de tu vivienda." };
  // ! En una sola línea: un salto de línea agregaría párrafos al certificado firmado (la base lo repite).
  const purpose = input.purpose.replace(/\s+/g, " ").trim();
  if (purpose.length > MAX_PURPOSE) return { ok: false, message: `El motivo admite hasta ${MAX_PURPOSE} caracteres.` };
  return { ok: true, people, purpose: purpose || undefined };
}
