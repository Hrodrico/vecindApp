/**
 * RUT chileno: número + dígito verificador (módulo 11). Se guarda sin puntos y con guion
 * ("12345678-5") y se muestra con puntos ("12.345.678-5").
 */

/** Dígito verificador de un número de RUT. */
export function rutCheckDigit(body: string): string {
  let sum = 0;
  let factor = 2;
  for (let i = body.length - 1; i >= 0; i--) {
    sum += Number(body[i]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const digit = 11 - (sum % 11);
  return digit === 11 ? "0" : digit === 10 ? "K" : String(digit);
}

/**
 * Normaliza lo que se escribió ("12.345.678-5", "123456785", "12345678 k") a "12345678-5".
 * Devuelve null si no es un RUT válido (formato o dígito verificador).
 */
export function normalizeRut(value: string): string | null {
  const clean = value.replace(/[.\s-]/g, "").toUpperCase();
  const match = /^(\d{1,8})([\dK])$/.exec(clean);
  if (!match) return null;
  const [, rawBody, digit] = match;
  const body = rawBody.replace(/^0+(?=\d)/, "");
  return rutCheckDigit(body) === digit ? `${body}-${digit}` : null;
}

/**
 * Formatea el RUT mientras se escribe, en todos los campos de RUT de la app: deja solo números y la K del
 * dígito verificador, quita los ceros iniciales y pone puntos y guion ("123456785" → "12.345.678-5",
 * "12.345.678-k" → "12.345.678-K"). El último carácter es siempre el dígito verificador. La validación
 * (formato y dígito verificador) sigue en `normalizeRut`.
 */
export function rutInput(value: string): string {
  const clean = value
    .toUpperCase()
    .replace(/[^\dK]/g, "")
    .replace(/K(?=.)/g, "")
    .replace(/^0+/, "")
    .slice(0, 9);
  if (clean.length < 2) return clean;
  return formatRut(`${clean.slice(0, -1)}-${clean.slice(-1)}`);
}

/** Pasaporte o documento extranjero listo para guardar (sin separadores, en mayúsculas), o null si no sirve. */
export function normalizeForeignId(value: string): string | null {
  const id = value.replace(/[.\s-]/g, "").toUpperCase();
  return /^[A-Z0-9]{4,20}$/.test(id) ? id : null;
}

/** Cómo se muestra el documento de una persona: "RUT 12.345.678-5" o "Documento AAB123456". */
export function formatDocument(document: { rut?: string; foreignId?: string }): string | undefined {
  if (document.rut) return `RUT ${formatRut(document.rut)}`;
  if (document.foreignId) return `Documento ${document.foreignId}`;
  return undefined;
}

/** "12345678-5" → "12.345.678-5". */
export function formatRut(rut: string): string {
  const [body, digit] = rut.split("-");
  return `${body.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}-${digit}`;
}
