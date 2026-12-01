import { normalizeRut } from "@/lib/rut";
import type { ParkingReservation, VisitorEntryInput, VisitorKind, VisitorParking } from "@/types/content";
import type { ParkingSpot } from "@/types/site";

/**
 * Reglas del registro de visitas. Funciones puras: sirven igual con el modo demo y con la base de
 * datos, y el servidor las aplica antes de guardar.
 */

export const visitorKindLabels: Record<VisitorKind, string> = {
  visit: "Visita",
  contractor: "Maestro o empresa",
};

export const visitorParkingLabels: Record<VisitorParking, string> = {
  visitor_spot: "Estacionamiento de visitas",
  unit_parking: "Estacionamiento de la vivienda",
  street: "Afuera de la casa",
  none: "Sin vehículo",
};

export const visitorKinds = Object.keys(visitorKindLabels) as VisitorKind[];
export const visitorParkingOptions = Object.keys(visitorParkingLabels) as VisitorParking[];

const MAX_NAME = 60;
const MINUTE = 60_000;
/** Una visita puede llegar hasta esta cantidad de minutos antes de que empiece su reserva. */
export const EARLY_ARRIVAL_MINUTES = 60;

/** "ab-cd 12" → "ABCD12". null si no parece una patente (4 a 8 letras y números). */
export function normalizePlate(value: string): string | null {
  const plate = value.replace(/[\s.-]/g, "").toUpperCase();
  return /^[A-Z0-9]{4,8}$/.test(plate) ? plate : null;
}

export type VisitorFormFields = {
  unitId: string;
  kind: string;
  firstName: string;
  lastName: string;
  rut: string;
  phone: string;
  plate: string;
  parking: string;
  spotId: string;
};

export type ParsedVisitor = { ok: true; input: VisitorEntryInput } | { ok: false; message: string };

/** Valida y normaliza lo que se escribió en el formulario de ingreso. */
export function parseVisitorEntry(
  fields: VisitorFormFields,
  context: { unitIds: string[]; spots: ParkingSpot[] },
): ParsedVisitor {
  if (!context.unitIds.includes(fields.unitId)) return { ok: false, message: "Elige la vivienda a la que va." };
  if (!visitorKinds.includes(fields.kind as VisitorKind)) return { ok: false, message: "Elige el tipo de visita." };

  const firstName = fields.firstName.trim();
  const lastName = fields.lastName.trim();
  if (!firstName || !lastName) return { ok: false, message: "Escribe el nombre y el apellido." };
  if (firstName.length > MAX_NAME || lastName.length > MAX_NAME) {
    return { ok: false, message: `El nombre y el apellido tienen como máximo ${MAX_NAME} caracteres.` };
  }

  const rut = normalizeRut(fields.rut);
  if (!rut) return { ok: false, message: "El RUT no es válido. Revisa el número y el dígito verificador." };

  if (!visitorParkingOptions.includes(fields.parking as VisitorParking)) {
    return { ok: false, message: "Indica dónde deja el vehículo." };
  }
  const parking = fields.parking as VisitorParking;

  let plate: string | undefined;
  if (parking !== "none") {
    const normalized = normalizePlate(fields.plate);
    if (!normalized) return { ok: false, message: "Escribe la patente (4 a 8 letras y números)." };
    plate = normalized;
  }

  let spotId: string | undefined;
  if (parking === "visitor_spot") {
    if (!context.spots.some((spot) => spot.id === fields.spotId)) {
      return { ok: false, message: "Elige el estacionamiento de visitas que ocupa." };
    }
    spotId = fields.spotId;
  }

  const phone = fields.phone.trim() || undefined;
  const kind = fields.kind as VisitorKind;
  return { ok: true, input: { unitId: fields.unitId, kind, firstName, lastName, rut, phone, plate, parking, spotId } };
}

/**
 * Reserva de la vivienda en ese estacionamiento que la visita viene a usar: en curso o que empieza
 * dentro de `EARLY_ARRIVAL_MINUTES`. Se vincula al ingreso para liberarla cuando la visita salga.
 */
export function findReservationForVisitor(
  reservations: ParkingReservation[],
  unitId: string,
  spotId: string,
  now: Date,
): ParkingReservation | undefined {
  const limit = now.getTime() + EARLY_ARRIVAL_MINUTES * MINUTE;
  return reservations
    .filter(
      (r) =>
        !r.cancelledAt &&
        r.unitId === unitId &&
        r.spotId === spotId &&
        new Date(r.endsAt) > now &&
        new Date(r.startsAt).getTime() <= limit,
    )
    .toSorted((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
}
