import { parse } from "mrz";
import { normalizeRut } from "@/lib/rut";

/**
 * Lectura de documentos chilenos en el celular de conserjería, sin servicios externos:
 * - la cédula de identidad: el QR del reverso (RUT y, en la cédula nueva, el nombre) y la zona de lectura
 *   mecánica (MRZ: las 3 líneas con "<<<", con RUT y nombre);
 * - la licencia de conducir: el QR del frente, que trae solo el RUN (el nombre impreso queda bajo el sello
 *   de Carabineros y el OCR no lo lee bien).
 * Funciones puras: la cámara y el OCR viven en `IdScanner`.
 */

/** Documento que se leyó: cédula de identidad o licencia de conducir. */
export type IdDocument = "id-card" | "license";

/**
 * Lo que se lee de un documento. El nombre viene en la MRZ y en el QR de la cédula nueva.
 * * `source`: de dónde salió el nombre. La MRZ no lleva tildes ni ñ (hay que revisarlo); el QR sí.
 * * "history": un documento sin nombre (cédula antigua, licencia) de una visita que ya vino; el nombre es el
 * * de su último ingreso.
 */
export type IdCardData = {
  rut: string;
  firstName?: string;
  lastName?: string;
  source: "qr" | "mrz" | "history";
  document: IdDocument;
};

/** Un carácter reconocido por el OCR y su borde izquierdo en la imagen. */
export type OcrSymbol = { char: string; x: number };
/** Una línea del OCR, con sus caracteres en orden. */
export type OcrLine = OcrSymbol[];

/**
 * Valor de un parámetro del enlace, decodificado a mano: el QR de la cédula nueva codifica el nombre en
 * Latin-1 ("M%D3NICA" = "MÓNICA"), que `URLSearchParams` convierte en "�". Si es UTF-8, se respeta.
 */
function queryParam(url: string, name: string): string | null {
  const raw = url.match(new RegExp(`[?&]${name}=([^&#]*)`))?.[1];
  if (raw === undefined) return null;
  const value = raw.replace(/\+/g, " ");
  try {
    return decodeURIComponent(value);
  } catch {
    const bytes = value.match(/%[0-9A-Fa-f]{2}|[^%]/g) ?? [];
    return bytes.map((part) => (part.length === 3 ? String.fromCharCode(parseInt(part.slice(1), 16)) : part)).join("");
  }
}

/**
 * Nombre del QR de la cédula nueva: "NOMBRES  APELLIDOS", separados por dos espacios.
 * ! Sin esa separación no se sabe dónde terminan los nombres (hay apellidos compuestos): se ignora.
 */
function nameFromQr(value: string | null): Pick<IdCardData, "firstName" | "lastName"> {
  const [first, last, ...rest] = (value ?? "").trim().split(/\s{2,}/);
  if (!first || !last || rest.length > 0) return {};
  return { firstName: titleCase(first), lastName: titleCase(last) };
}

/**
 * Datos de la cédula desde el texto de su código QR: un enlace del Registro Civil
 * (…/docstatus?RUN=12345678-5&type=CEDULA&serial=…). La cédula nueva agrega el nombre (`&name=…`);
 * la antigua solo trae el RUT.
 */
export function idCardFromQr(text: string): IdCardData | null {
  const url = text.trim();
  try {
    new URL(url);
  } catch {
    return null;
  }
  const run = queryParam(url, "RUN");
  const rut = run ? normalizeRut(run) : null;
  return rut ? { rut, ...nameFromQr(queryParam(url, "name")), source: "qr", document: "id-card" } : null;
}

/** Número de serie de la licencia ("CA26800476"): letras de la serie y el folio. */
const LICENSE_SERIAL = /^[A-Z]{1,3}\d{6,}$/;

/**
 * RUN desde el QR del frente de la licencia de conducir: campos separados por ";"
 * ("12345678-5;  CA12345678;<código de verificación>;false"). Solo se usa el RUN: el número de serie y
 * el código de verificación no se guardan.
 * ! Sin dígito de control en el resto: se exige el formato de la serie para no confundirlo con otro QR.
 */
export function idCardFromLicenseQr(text: string): IdCardData | null {
  const [run, serial, ...rest] = text.trim().split(";");
  if (!serial || rest.length === 0 || !LICENSE_SERIAL.test(serial.trim())) return null;
  const rut = normalizeRut(run.trim());
  return rut ? { rut, source: "qr", document: "license" } : null;
}

/** Datos desde el QR de un documento: la cédula (enlace del Registro Civil) o la licencia de conducir. */
export function idCardFromCode(text: string): IdCardData | null {
  return idCardFromQr(text) ?? idCardFromLicenseQr(text);
}

const MRZ_LENGTH = 30;
const pad = (line: string) => line.padEnd(MRZ_LENGTH, "<").slice(0, MRZ_LENGTH);

/** Línea 2: nacimiento y su dígito, sexo, vencimiento y su dígito, y nacionalidad (18 caracteres fijos). */
const LINE_2 = /\d{7}[MF<]\d{7}[A-Z]{3}/;

/** Confusiones típicas del OCR entre letras y números. */
const swaps: Record<string, string> = {
  5: "S",
  S: "5",
  0: "O",
  O: "0",
  1: "I",
  I: "1",
  8: "B",
  B: "8",
  2: "Z",
  Z: "2",
};

/** Tres o más "<" seguidos solo existen en el relleno: lo que sigue es ruido del OCR. */
function cutFiller(line: string, from: number): string {
  const at = line.indexOf("<<<", from);
  return at === -1 ? line : line.slice(0, at);
}

/**
 * Las 3 líneas de la MRZ (formato TD1, 3 × 30) dentro de lo que leyó el OCR, o null si no están.
 * * Se ubica por la línea 2 (la de formato más fijo) y se descarta lo que empieza a la izquierda de ella:
 * * las 3 líneas parten alineadas, y el ruido (el borde de la tarjeta, la profesión) no.
 */
export function findMrzLines(lines: OcrLine[]): [string, string, string] | null {
  const texts = lines.map((line) => line.map((s) => s.char).join(""));
  const index = texts.findIndex((text) => LINE_2.test(text));
  if (index < 1 || index + 1 >= lines.length) return null;
  const line2 = lines[index];
  const start = texts[index].search(LINE_2);
  const left = line2[start].x;
  const charWidth = (line2[line2.length - 1].x - left) / Math.max(line2.length - start - 1, 1);
  const aligned = (line: OcrLine) =>
    line
      .filter((s) => s.x >= left - charWidth * 0.6)
      .map((s) => s.char)
      .join("");
  const line1 = aligned(lines[index - 1]);
  const line3 = aligned(lines[index + 1]);
  // * En la línea 3, "<<" separa apellidos de nombres una sola vez: un segundo "<<" ya es relleno.
  const separator = line3.indexOf("<<");
  const end3 = separator === -1 ? -1 : line3.indexOf("<<", separator + 2);
  return [
    // * En la línea 1, el relleno empieza después del número de documento y su dígito (posición 15).
    pad(cutFiller(line1, 15)),
    pad(texts[index].slice(start)),
    pad(end3 === -1 ? line3 : line3.slice(0, end3)),
  ];
}

type MrzResult = ReturnType<typeof parse>;

function parseMrz(lines: string[]): MrzResult | null {
  try {
    return parse(lines);
  } catch {
    return null;
  }
}

/**
 * Valida con los dígitos de control. Si no calzan, prueba cambiando hasta dos caracteres ambiguos de la
 * línea 1 (ej: "S" leída como "5"); con más cambios, el dígito de control podría calzar por azar.
 */
function validMrz([line1, line2, line3]: [string, string, string]): MrzResult | null {
  const first = parseMrz([line1, line2, line3]);
  if (first?.valid) return first;
  const ambiguous = [...line1].flatMap((char, i) => (i >= 5 && swaps[char] ? [i] : []));
  for (let a = 0; a < ambiguous.length; a++) {
    for (let b = a; b < ambiguous.length; b++) {
      const chars = [...line1];
      chars[ambiguous[a]] = swaps[chars[ambiguous[a]]];
      if (b !== a) chars[ambiguous[b]] = swaps[chars[ambiguous[b]]];
      const result = parseMrz([chars.join(""), line2, line3]);
      if (result?.valid) return result;
    }
  }
  return null;
}

/** "PEREZ SOTO" → "Perez Soto" (y "MÓNICA" → "Mónica"). La MRZ no lleva tildes ni ñ: conserjería las corrige. */
function titleCase(value: string): string {
  return value
    .toLowerCase()
    .split(" ")
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * RUT y nombre desde la MRZ, solo si pasa todos sus dígitos de control. El RUN va en los datos
 * opcionales de la línea 2 ("12345678<5": número, "<" y dígito verificador).
 * ! El nombre no tiene dígito de control: el escáner exige dos lecturas iguales (`sameIdCard`).
 */
export function idCardFromMrz(lines: OcrLine[]): IdCardData | null {
  const mrz = findMrzLines(lines);
  const result = mrz && validMrz(mrz);
  if (!mrz || !result) return null;
  const run = mrz[1].slice(18, 29).match(/^(\d{7,8})<([\dK])/);
  const rut = run ? normalizeRut(`${run[1]}-${run[2]}`) : null;
  const { firstName, lastName } = result.fields;
  if (!rut || !firstName || !lastName) return null;
  return { rut, firstName: titleCase(firstName), lastName: titleCase(lastName), source: "mrz", document: "id-card" };
}

/** Dos lecturas de la misma cédula con los mismos datos (para aceptar un nombre, que no tiene dígito de control). */
export function sameIdCard(a: IdCardData | null, b: IdCardData | null): boolean {
  return Boolean(a && b && a.rut === b.rut && a.firstName === b.firstName && a.lastName === b.lastName);
}
