import { z } from "zod";
import { overlaps } from "@/lib/parking";
import { documentSchema, MAX_NAME, plateSchema, requiredText } from "@/lib/form-schemas";
import { normalizeRut } from "@/lib/rut";
import { normalizeSearch } from "@/lib/search";
import type {
  BusySlot,
  ParkingReservation,
  VisitorEntry,
  VisitorEntryInput,
  VisitorKind,
  VisitorParking,
} from "@/types/content";
import type { ParkingSpot } from "@/types/site";

/**
 * Reglas del registro de visitas. El esquema (zod) es el mismo en el navegador (validar cada campo
 * al escribir o al salir de él) y en el servidor (validar el formulario completo antes de guardar).
 */

export const visitorKindLabels: Record<VisitorKind, string> = {
  visit: "Visita",
  contractor: "Servicio",
};

/** Ejemplos bajo cada tipo, para que se entienda sin explicarlo. */
export const visitorKindHints: Record<VisitorKind, string> = {
  visit: "Familia o amigos",
  contractor: "Maestro, técnico o empresa",
};

/**
 * Si la ocupación de un estacionamiento de visitas sin reserva cuenta para el límite de reservas
 * vigentes de la vivienda. Un servicio no: a veces deja el vehículo afuera de la casa y no debe
 * quitarle cupos a la vivienda que tiene visitas.
 */
export const visitorKindCountsTowardLimit: Record<VisitorKind, boolean> = {
  visit: true,
  contractor: false,
};

export const visitorParkingLabels: Record<VisitorParking, string> = {
  visitor_spot: "Estacionamiento de visitas",
  unit_parking: "Estacionamiento de la vivienda",
  street: "Afuera de la casa",
  none: "Sin vehículo",
};

export const visitorKinds = Object.keys(visitorKindLabels) as VisitorKind[];
export const visitorParkingOptions = Object.keys(visitorParkingLabels) as VisitorParking[];

const MAX_PHONE = 20;
const MINUTE = 60_000;
/** Una visita puede llegar hasta esta cantidad de minutos antes de que empiece su reserva. */
export const EARLY_ARRIVAL_MINUTES = 60;
/**
 * ! Una visita pasada de plazo sigue ocupando su estacionamiento: se informa ocupado hasta esta
 * ! cantidad de minutos desde ahora. Debe coincidir con parking_busy_slots() en la base.
 */
export const OVERSTAY_HOLD_MINUTES = 60;
/** Largo máximo de la nota de conserjería al extender un plazo. */
export const MAX_VISITOR_NOTE = 200;

// * Campos sueltos: el formulario los valida al salir de cada uno.
export function nameSchema(label: "nombre" | "apellido") {
  return requiredText(label, MAX_NAME);
}

export const phoneSchema = z
  .string()
  .trim()
  .max(MAX_PHONE, `Como máximo ${MAX_PHONE} caracteres.`)
  .refine((value) => value === "" || /^\+?[\d\s()-]{6,}$/.test(value), "Escribe solo números (ej: +56 9 1234 5678).")
  .transform((value) => value || undefined);

export type VisitorFormFields = {
  unitId: string;
  kind: string;
  firstName: string;
  lastName: string;
  /** RUT o, con `foreignDocument`, el pasaporte o documento de una visita extranjera. */
  rut: string;
  /** "on" si es extranjera sin RUT chileno. */
  foreignDocument: string;
  phone: string;
  plate: string;
  /** "on" si la patente es extranjera (sin formato chileno). */
  foreignPlate: string;
  parking: string;
  spotId: string;
};

export type VisitorField = keyof VisitorFormFields;

/** Mensaje de error de cada campo inválido, para marcarlo en rojo en el formulario. */
export type FieldErrors = Partial<Record<VisitorField, string>>;

export type ParsedVisitor =
  { ok: true; input: VisitorEntryInput } | { ok: false; message: string; fieldErrors: FieldErrors };

function baseSchema(context: { unitIds: string[] }) {
  return z.object({
    unitId: z.string().refine((id) => context.unitIds.includes(id), "Elige la vivienda a la que va."),
    kind: z.enum(visitorKinds as [VisitorKind, ...VisitorKind[]], { error: "Elige el tipo de visita." }),
    firstName: nameSchema("nombre"),
    lastName: nameSchema("apellido"),
    phone: phoneSchema,
    parking: z.enum(visitorParkingOptions as [VisitorParking, ...VisitorParking[]], {
      error: "Indica dónde deja el vehículo.",
    }),
  });
}

/**
 * Valida y normaliza el formulario de ingreso y devuelve el error de cada campo.
 * * El documento, la patente y el estacionamiento se validan aparte (dependen de otra casilla o de
 * * dónde deja el vehículo) y siempre, aunque haya otros campos inválidos: así cada campo se marca al salir de él.
 */
export function parseVisitorEntry(
  fields: VisitorFormFields,
  context: { unitIds: string[]; spots: ParkingSpot[] },
): ParsedVisitor {
  const fieldErrors: FieldErrors = {};
  const base = baseSchema(context).safeParse(fields);
  if (!base.success) {
    for (const issue of base.error.issues) {
      const field = issue.path[0] as VisitorField | undefined;
      if (field && !fieldErrors[field]) fieldErrors[field] = issue.message;
    }
  }

  // * Toda visita se identifica: RUT o, si es extranjera, su pasaporte o documento.
  const document = documentSchema(fields.foreignDocument === "on", true).safeParse(fields.rut);
  if (!document.success) fieldErrors.rut = document.error.issues[0]?.message;

  let plate: string | undefined;
  if (fields.parking !== "none") {
    const parsed = plateSchema(fields.foreignPlate === "on").safeParse(fields.plate);
    if (parsed.success) plate = parsed.data;
    else fieldErrors.plate = parsed.error.issues[0]?.message;
  }

  let spotId: string | undefined;
  if (fields.parking === "visitor_spot") {
    if (context.spots.some((spot) => spot.id === fields.spotId)) spotId = fields.spotId;
    else fieldErrors.spotId = "Elige el estacionamiento de visitas que ocupa.";
  }

  const first = Object.values(fieldErrors)[0];
  if (!base.success || !document.success || first)
    return { ok: false, message: first ?? "Revisa los datos.", fieldErrors };
  const { unitId, kind, firstName, lastName, phone, parking } = base.data;
  return { ok: true, input: { unitId, kind, firstName, lastName, ...document.data, phone, plate, parking, spotId } };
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

/**
 * Ocupación de una visita que llega sin reserva a un estacionamiento de visitas: desde ahora y por
 * el máximo de horas de una reserva (no se le pregunta cuánto se queda; al salir se libera). Si
 * otra reserva empieza antes, termina ahí. null si el estacionamiento está ocupado ahora.
 */
export function visitorOccupancy(
  busy: BusySlot[],
  spotId: string,
  now: Date,
  maxHours: number,
): { startsAt: Date; endsAt: Date; shortened: boolean } | null {
  const fullEnd = new Date(now.getTime() + maxHours * 60 * MINUTE);
  const slots = busy.filter((slot) => slot.spotId === spotId);
  if (
    slots.some((slot) =>
      overlaps(now, new Date(now.getTime() + MINUTE), new Date(slot.startsAt), new Date(slot.endsAt)),
    )
  ) {
    return null;
  }
  const next = slots
    .map((slot) => new Date(slot.startsAt))
    .filter((start) => start > now && start < fullEnd)
    .toSorted((a, b) => a.getTime() - b.getTime())[0];
  return { startsAt: now, endsAt: next ?? fullEnd, shortened: Boolean(next) };
}

export type StayStatus = "ok" | "soon" | "overdue";

/**
 * Plazo de una visita que sigue dentro y ocupa una reserva: vigente, por vencer (dentro de
 * `warningMinutes`, para avisar a la vivienda) o vencido (conserjería decide con la administración
 * si se extiende, se multa o se pide que se retire). null si no ocupa un estacionamiento de visitas.
 */
export function visitorStay(
  entry: Pick<VisitorEntry, "exitedAt" | "spotId">,
  reservation: Pick<ParkingReservation, "endsAt" | "cancelledAt"> | undefined,
  now: Date,
  warningMinutes: number,
): { endsAt: Date; status: StayStatus } | null {
  if (entry.exitedAt || !entry.spotId || !reservation || reservation.cancelledAt) return null;
  const endsAt = new Date(reservation.endsAt);
  const left = endsAt.getTime() - now.getTime();
  return { endsAt, status: left <= 0 ? "overdue" : left <= warningMinutes * MINUTE ? "soon" : "ok" };
}

/**
 * Estacionamientos que siguen ocupados por una visita pasada de plazo, como horarios ocupados
 * (desde que venció hasta `OVERSTAY_HOLD_MINUTES` desde ahora). Lo mismo que agrega
 * parking_busy_slots() en la base.
 */
export function overstaySlots(entries: VisitorEntry[], reservations: ParkingReservation[], now: Date): BusySlot[] {
  const until = new Date(now.getTime() + OVERSTAY_HOLD_MINUTES * MINUTE).toISOString();
  return entries.flatMap((entry) => {
    const reservation = reservations.find((r) => r.id === entry.reservationId);
    if (
      entry.exitedAt ||
      !entry.spotId ||
      !reservation ||
      reservation.cancelledAt ||
      new Date(reservation.endsAt) > now
    )
      return [];
    return [{ spotId: entry.spotId, startsAt: reservation.endsAt, endsAt: until }];
  });
}

/**
 * Nuevo plazo al extender en `hours` la reserva que ocupa una visita: desde su plazo actual o desde
 * ahora si ya venció, sin pasar la siguiente reserva de ese estacionamiento (`shortened`). null si
 * otra reserva ya lo ocupa (la visita debe moverse o retirarse).
 */
export function extendedStay(
  reservation: ParkingReservation,
  reservations: ParkingReservation[],
  hours: number,
  now: Date,
): { endsAt: Date; shortened: boolean } | null {
  const currentEnd = new Date(reservation.endsAt);
  const base = currentEnd > now ? currentEnd : now;
  const wanted = new Date(base.getTime() + hours * 60 * MINUTE);
  // * Todo lo que empiece entre el plazo actual y el nuevo choca (también lo que empezó mientras estaba vencido).
  const next = reservations
    .filter(
      (r) =>
        r.id !== reservation.id &&
        !r.cancelledAt &&
        r.spotId === reservation.spotId &&
        new Date(r.endsAt) > currentEnd &&
        new Date(r.startsAt) < wanted,
    )
    .map((r) => new Date(r.startsAt))
    .toSorted((a, b) => a.getTime() - b.getTime())[0];
  if (!next) return { endsAt: wanted, shortened: false };
  return next > base ? { endsAt: next, shortened: true } : null;
}

/**
 * RUT de la cédula de identidad chilena desde el texto de su código QR: un enlace del Registro Civil
 * (…/docstatus?RUN=12345678-5&type=CEDULA&serial=…). El QR no trae el nombre.
 */
export function rutFromIdCardQr(text: string): string | null {
  try {
    const run = new URL(text.trim()).searchParams.get("RUN");
    return run ? normalizeRut(run) : null;
  } catch {
    return null;
  }
}

/** Si un ingreso coincide con lo que se busca: patente, nombre, apellido, RUT, documento o vivienda. */
export function matchesVisitorQuery(entry: VisitorEntry, unitLabel: string, query: string): boolean {
  const words = normalizeSearch(query).split(" ").filter(Boolean);
  if (words.length === 0) return true;
  const haystack = normalizeSearch(
    [
      entry.firstName,
      entry.lastName,
      unitLabel,
      entry.plate ?? "",
      entry.rut ?? "",
      entry.rut?.replace("-", "") ?? "",
      entry.foreignId ?? "",
    ].join(" "),
  );
  return words.every((word) => haystack.includes(word.replace(/[.-]/g, "")) || haystack.includes(word));
}
