/**
 * Patentes de vehículos. Se guardan sin separadores y en mayúsculas ("BBCC12") y se muestran con
 * guion ("BBCC-12").
 * * Formatos chilenos: autos AAAA-00 (desde 2007) y AA-0000 (antiguo); motos AAA-00 y AA-000.
 * * Patente extranjera (ej: visita de Argentina): 4 a 8 letras y números, sin formato fijo.
 */

export type PlateFormat = { pattern: RegExp; label: string; split: number };

export const chileanPlateFormats: PlateFormat[] = [
  { pattern: /^[A-Z]{4}\d{2}$/, label: "AAAA-00", split: 4 },
  { pattern: /^[A-Z]{2}\d{4}$/, label: "AA-0000", split: 2 },
  { pattern: /^[A-Z]{3}\d{2}$/, label: "AAA-00 (moto)", split: 3 },
  { pattern: /^[A-Z]{2}\d{3}$/, label: "AA-000 (moto)", split: 2 },
];

const FOREIGN = /^[A-Z0-9]{4,8}$/;

/** Quita espacios, guiones y puntos (incluido el "·" de la placa) y pasa a mayúsculas. */
export function cleanPlate(value: string): string {
  return value.replace(/[\s.·-]/g, "").toUpperCase();
}

/** Patente lista para guardar, o null si no tiene un formato válido. */
export function normalizePlate(value: string, options: { foreign?: boolean } = {}): string | null {
  const plate = cleanPlate(value);
  if (options.foreign) return FOREIGN.test(plate) ? plate : null;
  return chileanPlateFormats.some((format) => format.pattern.test(plate)) ? plate : null;
}

/** "BBCC12" → "BBCC-12"; una extranjera se muestra tal cual. */
export function formatPlate(plate: string): string {
  const format = chileanPlateFormats.find((f) => f.pattern.test(plate));
  return format ? `${plate.slice(0, format.split)}-${plate.slice(format.split)}` : plate;
}

/** Largo máximo de una patente extranjera (ej: Argentina "AB123CD", Brasil "ABC1D23", Bolivia "1234ABC"). */
export const FOREIGN_PLATE_MAX = 8;

/**
 * Formatea la patente mientras se escribe, en todos los campos de patente de la app. Una chilena queda en
 * mayúsculas y con el guion entre letras y números ("bbcc12" → "BBCC-12", "ab1234" → "AB-1234"): en los
 * cuatro formatos (autos y motos) primero van las letras, así que solo entra lo que calza (hasta 4 letras;
 * con 2 letras, hasta 4 números; con 3 o 4, hasta 2). Una extranjera no tiene formato fijo: solo letras y
 * números en mayúsculas, sin separadores. La validación sigue en `normalizePlate`.
 */
export function plateInput(value: string, { foreign = false }: { foreign?: boolean } = {}): string {
  const plate = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (foreign) return plate.slice(0, FOREIGN_PLATE_MAX);
  const letters = /^[A-Z]{0,4}/.exec(plate)?.[0] ?? "";
  const maxDigits = letters.length === 2 ? 4 : letters.length > 2 ? 2 : 0;
  const digits = (/^\d*/.exec(plate.slice(letters.length))?.[0] ?? "").slice(0, maxDigits);
  return digits ? `${letters}-${digits}` : letters;
}
