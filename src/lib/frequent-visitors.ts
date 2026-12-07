import { z } from "zod";
import { documentSchema, MAX_NAME, personNameSchema, plateSchema } from "@/lib/form-schemas";
import { formatPlate } from "@/lib/plate";
import { formatDocument } from "@/lib/rut";
import { normalizeSearch } from "@/lib/search";
import type {
  FrequentVisitor,
  FrequentVisitorInput,
  FrequentVisitorRelation,
  FrequentVisitorStatus,
  UnitRelation,
} from "@/types/content";

/**
 * Reglas de las visitas frecuentes (el "libro rojo" de conserjería): quién las pide, el límite por
 * vivienda, qué espera el visto bueno de la administración y cómo reconocerlas al registrar un ingreso.
 * * La base vuelve a exigir quién pide, el límite y las patentes (funciones request_frequent_visitor() y otras).
 */

export const frequentRelationLabels: Record<FrequentVisitorRelation, string> = {
  family: "Familiar",
  household_worker: "Trabajador/a de casa particular",
  friend: "Amistad",
  other: "Otro",
};

export const frequentRelations = Object.keys(frequentRelationLabels) as FrequentVisitorRelation[];

export const frequentStatusLabels: Record<FrequentVisitorStatus, string> = {
  pending: "Por aprobar",
  approved: "Aprobada",
  rejected: "Rechazada",
  removed: "Dada de baja",
};

/** Patentes por visita frecuente. Debe coincidir con frequent_visitor_max_plates() en la base. */
export const MAX_FREQUENT_PLATES = 3;

/** Largo máximo de la nota de la administración al aprobar o rechazar. Debe coincidir con la base. */
export const MAX_REVIEW_NOTE = 200;

/**
 * ! Quién de la vivienda pide o da de baja visitas frecuentes: propietario, cónyuge o arrendatario.
 * ! Un residente no (puede ser un hijo menor de edad). La base repite la regla en is_unit_holder().
 */
const holderRelations: readonly UnitRelation[] = ["owner", "owner_spouse", "tenant"];

export function canManageFrequentVisitors(relation: UnitRelation | undefined): boolean {
  return relation !== undefined && holderRelations.includes(relation);
}

/** Pendiente o aprobada: ocupa un cupo de la vivienda y se ve en su libro. */
export function isActiveFrequent(visitor: Pick<FrequentVisitor, "status">): boolean {
  return visitor.status === "pending" || visitor.status === "approved";
}

/** Cupos usados de una vivienda (pendientes y aprobadas). */
export function frequentCount(visitors: FrequentVisitor[], unitId: string): number {
  return visitors.filter((visitor) => visitor.unitId === unitId && isActiveFrequent(visitor)).length;
}

/** Espera el visto bueno: una visita nueva o una patente nueva de una ya aprobada. */
export function awaitsReview(visitor: FrequentVisitor): boolean {
  return (
    visitor.status === "pending" || (visitor.status === "approved" && visitor.plates.some((plate) => !plate.approved))
  );
}

export function frequentVisitorName(visitor: Pick<FrequentVisitor, "firstName" | "lastName">): string {
  return `${visitor.firstName} ${visitor.lastName}`.trim();
}

/** "Familiar · 12.345.678-5 · BBCC-12" para listas y correos. */
export function frequentVisitorSummary(visitor: FrequentVisitor, options: { onlyApprovedPlates?: boolean } = {}) {
  const plates = visitor.plates
    .filter((plate) => plate.approved || !options.onlyApprovedPlates)
    .map((plate) => formatPlate(plate.plate));
  return [
    visitor.relation ? frequentRelationLabels[visitor.relation] : undefined,
    formatDocument(visitor),
    plates.join(", ") || undefined,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Lo mínimo para reconocer una visita frecuente al registrar un ingreso. */
export type FrequentMatchable = Pick<FrequentVisitor, "unitId" | "status" | "rut" | "foreignId"> & {
  plates: Pick<FrequentVisitor["plates"][number], "plate" | "approved">[];
};

/** Visitas aprobadas que coinciden con el documento (o, si no lo trae, con una patente aprobada), de cualquier vivienda. */
export function matchFrequentVisitors<T extends FrequentMatchable>(
  visitors: T[],
  query: { rut?: string; foreignId?: string; plate?: string },
): T[] {
  const approved = visitors.filter((visitor) => visitor.status === "approved");
  if (query.rut || query.foreignId)
    return approved.filter(
      (visitor) =>
        (query.rut !== undefined && visitor.rut === query.rut) ||
        (query.foreignId !== undefined && visitor.foreignId === query.foreignId),
    );
  if (!query.plate) return [];
  return approved.filter((visitor) => visitor.plates.some((plate) => plate.approved && plate.plate === query.plate));
}

/**
 * Visita frecuente aprobada de esa vivienda que coincide con el documento (o con una patente aprobada):
 * conserjería registra el ingreso sin anunciarla.
 */
export function findFrequentVisitor<T extends FrequentMatchable>(
  visitors: T[],
  query: { unitId: string; rut?: string; foreignId?: string; plate?: string },
): T | undefined {
  return matchFrequentVisitors(visitors, query).find((visitor) => visitor.unitId === query.unitId);
}

/**
 * Texto buscable de una visita del libro (para `matchesSearch`): nombre, vivienda, documento (RUT con y
 * sin puntos ni guion) y patentes.
 */
export function frequentSearchText(visitor: FrequentVisitor, unitLabel: string): string {
  return normalizeSearch(
    [
      visitor.firstName,
      visitor.lastName,
      unitLabel,
      visitor.rut?.replace("-", "") ?? "",
      visitor.foreignId ?? "",
      ...visitor.plates.map((plate) => plate.plate),
    ].join(" "),
  );
}

/** Las que una persona se puede llevar al mudarse: las que pidió para esa vivienda y siguen vigentes. */
export function movableFrequentVisitors(visitors: FrequentVisitor[], personId: string, unitId: string) {
  return visitors.filter(
    (visitor) => visitor.unitId === unitId && visitor.requestedBy === personId && isActiveFrequent(visitor),
  );
}

export type FrequentVisitorFormFields = {
  unitId: string;
  firstName: string;
  lastName: string;
  /** RUT o, con `foreignDocument`, el pasaporte o documento. */
  rut: string;
  /** "on" si es extranjera sin RUT chileno. */
  foreignDocument: string;
  relation: string;
  plate: string;
  /** "on" si la patente es extranjera. */
  foreignPlate: string;
};

export type FrequentVisitorField = keyof FrequentVisitorFormFields;

export type FrequentVisitorFieldErrors = Partial<Record<FrequentVisitorField, string>>;

export type ParsedFrequentVisitor =
  { ok: true; input: FrequentVisitorInput } | { ok: false; message: string; fieldErrors: FrequentVisitorFieldErrors };

/** Relación opcional: vacía → sin relación. */
const relationSchema = z
  .string()
  .refine((value) => value === "" || (frequentRelations as string[]).includes(value), "Elige una relación de la lista.")
  .transform((value) => (value ? (value as FrequentVisitorRelation) : undefined));

/**
 * Valida y normaliza el formulario de una visita frecuente y devuelve el error de cada campo.
 * * Nombre, apellido y documento son obligatorios (conserjería la identifica); relación y patente, no.
 */
export function parseFrequentVisitor(
  fields: FrequentVisitorFormFields,
  context: { unitIds: string[] },
): ParsedFrequentVisitor {
  const fieldErrors: FrequentVisitorFieldErrors = {};
  if (!context.unitIds.includes(fields.unitId)) fieldErrors.unitId = "Elige la vivienda.";
  const firstName = personNameSchema("nombre", MAX_NAME).safeParse(fields.firstName);
  const lastName = personNameSchema("apellido", MAX_NAME).safeParse(fields.lastName);
  const document = documentSchema(fields.foreignDocument === "on", true).safeParse(fields.rut);
  const relation = relationSchema.safeParse(fields.relation);
  if (!firstName.success) fieldErrors.firstName = firstName.error.issues[0]?.message;
  if (!lastName.success) fieldErrors.lastName = lastName.error.issues[0]?.message;
  if (!document.success) fieldErrors.rut = document.error.issues[0]?.message;
  if (!relation.success) fieldErrors.relation = relation.error.issues[0]?.message;

  let plates: string[] = [];
  if (fields.plate.trim()) {
    const plate = plateSchema(fields.foreignPlate === "on").safeParse(fields.plate);
    if (plate.success) plates = [plate.data];
    else fieldErrors.plate = plate.error.issues[0]?.message;
  }

  const first = Object.values(fieldErrors)[0];
  if (first || !firstName.success || !lastName.success || !document.success || !relation.success)
    return { ok: false, message: first ?? "Revisa los datos.", fieldErrors };
  return {
    ok: true,
    input: {
      unitId: fields.unitId,
      firstName: firstName.data,
      lastName: lastName.data,
      ...document.data,
      relation: relation.data,
      plates,
    },
  };
}

/** Patente nueva de una visita frecuente: chilena o extranjera, sin pasar el máximo. */
export function parseFrequentPlate(
  value: string,
  foreign: boolean,
  current: number,
): { ok: true; plate: string } | { ok: false; message: string } {
  if (current >= MAX_FREQUENT_PLATES)
    return { ok: false, message: `Como máximo ${MAX_FREQUENT_PLATES} patentes por visita frecuente.` };
  const parsed = plateSchema(foreign).safeParse(value);
  return parsed.success
    ? { ok: true, plate: parsed.data }
    : { ok: false, message: parsed.error.issues[0]?.message ?? "La patente no es válida." };
}
