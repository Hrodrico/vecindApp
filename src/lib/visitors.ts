import { z } from "zod";
import { overlaps } from "@/lib/parking";
import { normalizePhone } from "@/lib/contact";
import {
  documentSchema,
  MAX_NAME,
  personNameSchema,
  plateSchema,
  REQUIRED_MESSAGE,
  requiredChoice,
  requiredEnum,
} from "@/lib/form-schemas";
import { normalizeSearch } from "@/lib/search";
import type {
  BusySlot,
  ParkingReservation,
  VisitorEntry,
  VisitorEntryInput,
  VisitorKind,
  VisitorParking,
} from "@/types/content";
import type { ParkingSpot, VisitorRules } from "@/types/site";

/**
 * Reglas del registro de visitas. El esquema (zod) es el mismo en el navegador (validar cada campo
 * al escribir o al salir de él) y en el servidor (validar el formulario completo antes de guardar).
 */

export const visitorKindLabels: Record<VisitorKind, string> = {
  visit: "Visita",
  contractor: "Servicio",
  delivery: "Repartidor",
  ride: "Transporte",
};

/** Ejemplos bajo cada tipo, para que se entienda sin explicarlo. */
export const visitorKindHints: Record<VisitorKind, string> = {
  visit: "Familia o amigos",
  contractor: "Maestro, técnico o empresa",
  delivery: "Comida, paquetes o supermercado",
  ride: "Uber, taxi o Cabify",
};

/**
 * Si la ocupación de un estacionamiento de visitas sin reserva cuenta para el límite de reservas
 * vigentes de la vivienda. Solo una visita: un servicio a veces deja el vehículo afuera de la casa, y
 * un repartidor o un transporte se van al rato; no deben quitarle cupos a la vivienda que tiene visitas.
 */
export const visitorKindCountsTowardLimit: Record<VisitorKind, boolean> = {
  visit: true,
  contractor: false,
  delivery: false,
  ride: false,
};

/**
 * Tipos que se pueden registrar sin identificar cuando hay apuro (a veces no traen cédula chilena):
 * pasan un momento y se reconocen por la patente o una descripción. Una visita o un servicio, nunca.
 */
export const visitorKindAllowsUnidentified: Record<VisitorKind, boolean> = {
  visit: false,
  contractor: false,
  delivery: true,
  ride: true,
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
/** Largo máximo de la descripción de un ingreso sin identificar. Debe coincidir con la base. */
export const MAX_VISITOR_DESCRIPTION = 80;

// * Campos sueltos: el formulario los valida al salir de cada uno.
export function nameSchema(label: "nombre" | "apellido") {
  return personNameSchema(label, MAX_NAME);
}

/** Empresa de un servicio, opcional: con números y signos ("3M", "Gas & Cía."), sin espacios de más. */
export const companySchema = z
  .string()
  .trim()
  .max(MAX_NAME, `Como máximo ${MAX_NAME} caracteres.`)
  .transform((value) => value.replace(/\s+/g, " ") || undefined);

/**
 * Teléfono opcional de la visita: chileno de 9 dígitos (se guarda como "9 1234 5678") o, si es
 * extranjero (ej: un repartidor), con "+" y el código de su país (8 a 15 dígitos).
 */
export const phoneSchema = z
  .string()
  .trim()
  .max(MAX_PHONE, `Como máximo ${MAX_PHONE} caracteres.`)
  .transform((value, ctx) => {
    if (!value) return undefined;
    const chilean = normalizePhone(value);
    if (chilean) return chilean;
    const digits = value.replace(/\D/g, "");
    if (/^\+[\d ]+$/.test(value) && !value.startsWith("+56") && digits.length >= 8 && digits.length <= 15)
      return `+${value.slice(1).replace(/\s+/g, " ").trim()}`;
    ctx.addIssue({
      code: "custom",
      message: "Escribe un celular de 9 dígitos (ej: 9 1234 5678) o, si es extranjero, con + y el código de país.",
    });
    return z.NEVER;
  });

/** Teléfono de la visita en el registro: no se pregunta, opcional u obligatorio (`config.visitors.phone`). */
export type VisitorPhoneMode = VisitorRules["phone"];

export type VisitorFormFields = {
  unitId: string;
  kind: string;
  /** "on" para registrar un repartidor o un transporte sin nombre ni documento. */
  unidentified: string;
  /** Cómo reconocerlo sin identificar (ej: "Rappi, bicicleta roja"). */
  description: string;
  /** Empresa de un servicio (opcional). */
  company: string;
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
    unitId: requiredChoice((id) => context.unitIds.includes(id), "Elige la vivienda a la que va."),
    kind: requiredEnum(visitorKinds as [VisitorKind, ...VisitorKind[]], "Elige el tipo de visita."),
    phone: phoneSchema,
    parking: requiredEnum(
      visitorParkingOptions as [VisitorParking, ...VisitorParking[]],
      "Indica dónde deja el vehículo.",
    ),
  });
}

/**
 * Valida y normaliza el formulario de ingreso y devuelve el error de cada campo.
 * * El documento, la patente y el estacionamiento se validan aparte (dependen de otra casilla o de
 * * dónde deja el vehículo) y siempre, aunque haya otros campos inválidos: así cada campo se marca al salir de él.
 */
export function parseVisitorEntry(
  fields: VisitorFormFields,
  context: { unitIds: string[]; spots: ParkingSpot[]; phone?: VisitorPhoneMode },
): ParsedVisitor {
  const fieldErrors: FieldErrors = {};
  // * Teléfono según el condominio: sin preguntarlo no se guarda; obligatorio, no puede ir vacío.
  const phoneMode = context.phone ?? "optional";
  if (phoneMode === "required" && !fields.phone.trim()) fieldErrors.phone = REQUIRED_MESSAGE;
  const base = baseSchema(context).safeParse(fields);
  if (!base.success) {
    for (const issue of base.error.issues) {
      const field = issue.path[0] as VisitorField | undefined;
      if (field && !fieldErrors[field]) fieldErrors[field] = issue.message;
    }
  }

  // * Sin identificar solo un repartidor o un transporte; con otro tipo, la casilla no cuenta.
  const kind = fields.kind as VisitorKind;
  const unidentified = fields.unidentified === "on" && visitorKindAllowsUnidentified[kind] === true;

  // * Toda visita se identifica: nombre, apellido y RUT o, si es extranjera, su pasaporte o documento.
  let identity: Pick<VisitorEntryInput, "firstName" | "lastName" | "rut" | "foreignId"> = {};
  if (!unidentified) {
    const firstName = nameSchema("nombre").safeParse(fields.firstName);
    const lastName = nameSchema("apellido").safeParse(fields.lastName);
    const document = documentSchema(fields.foreignDocument === "on", true).safeParse(fields.rut);
    if (!firstName.success) fieldErrors.firstName = firstName.error.issues[0]?.message;
    if (!lastName.success) fieldErrors.lastName = lastName.error.issues[0]?.message;
    if (!document.success) fieldErrors.rut = document.error.issues[0]?.message;
    if (firstName.success && lastName.success && document.success)
      identity = { firstName: firstName.data, lastName: lastName.data, ...document.data };
  }

  let plate: string | undefined;
  if (fields.parking !== "none") {
    const parsed = plateSchema(fields.foreignPlate === "on").safeParse(fields.plate);
    if (parsed.success) plate = parsed.data;
    else fieldErrors.plate = parsed.error.issues[0]?.message;
  }

  // * Sin identificar queda algo para reconocerlo: la patente o, si viene sin vehículo, una descripción.
  const description = fields.description.trim().replace(/\s+/g, " ") || undefined;
  if (description && description.length > MAX_VISITOR_DESCRIPTION)
    fieldErrors.description = `Como máximo ${MAX_VISITOR_DESCRIPTION} caracteres.`;
  else if (unidentified && fields.parking === "none" && !description)
    fieldErrors.description = "Sin vehículo, describe cómo reconocerlo (ej: Rappi, bicicleta roja).";

  const company = companySchema.safeParse(kind === "contractor" ? fields.company : "");
  if (!company.success) fieldErrors.company = company.error.issues[0]?.message;

  let spotId: string | undefined;
  if (fields.parking === "visitor_spot") {
    if (context.spots.some((spot) => spot.id === fields.spotId)) spotId = fields.spotId;
    else fieldErrors.spotId = "Elige el estacionamiento de visitas que ocupa.";
  }

  const first = Object.values(fieldErrors)[0];
  if (!base.success || first) return { ok: false, message: first ?? "Revisa los datos.", fieldErrors };
  const { unitId, parking } = base.data;
  const phone = phoneMode === "hidden" ? undefined : base.data.phone;
  return {
    ok: true,
    input: {
      unitId,
      kind: base.data.kind,
      ...(unidentified ? { unidentified: true } : identity),
      phone,
      plate,
      parking,
      spotId,
      ...(unidentified && description && { description }),
      ...(company.data && { company: company.data }),
    },
  };
}

/**
 * Reserva de la vivienda en ese estacionamiento que la visita viene a usar: en curso o que empieza
 * dentro de `EARLY_ARRIVAL_MINUTES`. Se vincula al ingreso para liberarla cuando la visita salga. La de un permiso
 * por obra no: es del auto de la casa.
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
        !r.permitId &&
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
 * Nombre de quien entró, o lo que se sabe si entró sin identificar (la descripción o, si no hay,
 * el tipo: "Repartidor sin identificar").
 */
export function visitorName(entry: Pick<VisitorEntry, "kind" | "firstName" | "lastName" | "description">): string {
  if (entry.firstName) return `${entry.firstName} ${entry.lastName ?? ""}`.trim();
  return entry.description ?? `${visitorKindLabels[entry.kind]} sin identificar`;
}

/** Si un ingreso coincide con lo que se busca: patente, nombre, apellido, empresa, descripción, RUT, documento o vivienda. */
export function matchesVisitorQuery(entry: VisitorEntry, unitLabel: string, query: string): boolean {
  const words = normalizeSearch(query).split(" ").filter(Boolean);
  if (words.length === 0) return true;
  const haystack = normalizeSearch(
    [
      entry.firstName ?? "",
      entry.lastName ?? "",
      entry.description ?? "",
      entry.company ?? "",
      unitLabel,
      entry.plate ?? "",
      entry.rut ?? "",
      entry.rut?.replace("-", "") ?? "",
      entry.foreignId ?? "",
    ].join(" "),
  );
  return words.every((word) => haystack.includes(word.replace(/[.-]/g, "")) || haystack.includes(word));
}
