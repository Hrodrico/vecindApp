import type { HouseholdMember } from "@/types/content";
import { formatDocument } from "./rut";

/**
 * Certificado de residencia: reglas puras para armar la solicitud que se envía a la administración.
 * * Hoy se envía por correo; el mismo texto y las mismas personas servirán para generar el PDF.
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

/** "María Soto González, RUT 17.515.782-4" (o su documento; si no tiene, se indica). */
export function personLine(person: HouseholdMember): string {
  return `${person.name}, ${formatDocument(person) ?? "sin RUT registrado"}`;
}

/** Fecha larga en la zona del condominio, ej: "27 de mayo de 2026". */
export function longDate(date: Date, locale: string, timeZone: string): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone }).format(date);
}

/** Completa la plantilla de la config ({vivienda}, {personas}…). Una línea vacía (ej: sin motivo) se quita. */
export function certificateRequestText(
  template: string,
  request: CertificateRequest,
  locale: string,
  timeZone: string,
): string {
  const values: Record<string, string> = {
    condominio: request.communityName,
    vivienda: request.unitLabel,
    personas: request.people.map((person) => `- ${personLine(person)}`).join("\n"),
    motivo: request.purpose ? `Lo necesito para: ${request.purpose}.` : "",
    solicitante: request.requesterName,
    fecha: longDate(request.date, locale, timeZone),
  };
  return template
    .replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match)
    .split(/\n{2,}/)
    .filter((paragraph) => paragraph.trim())
    .join("\n\n");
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
  const purpose = input.purpose.trim();
  if (purpose.length > MAX_PURPOSE) return { ok: false, message: `El motivo admite hasta ${MAX_PURPOSE} caracteres.` };
  return { ok: true, people, purpose: purpose || undefined };
}
