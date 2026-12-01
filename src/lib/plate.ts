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
