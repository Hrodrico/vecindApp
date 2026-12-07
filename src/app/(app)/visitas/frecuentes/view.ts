import {
  awaitsReview,
  frequentSearchText,
  frequentStatusLabels,
  frequentVisitorName,
  frequentVisitorSummary,
  frequentRelationLabels,
  frequentRelations,
} from "@/lib/frequent-visitors";
import { formatPlate } from "@/lib/plate";
import type { FrequentVisitor, Unit } from "@/types/content";
import type { FrequentVisitorItem } from "@/components/visitors/FrequentVisitorCard";

/** Relaciones para el formulario (todas opcionales). */
export const frequentRelationOptions = frequentRelations.map((relation) => ({
  value: relation,
  label: frequentRelationLabels[relation],
}));

/**
 * Visita frecuente → lo que muestra su tarjeta. `withUnit`: en el libro de todo el condominio. Conserjería
 * (`onlyApprovedPlates`) no ve las patentes que esperan el visto bueno.
 */
export function frequentVisitorItem(
  visitor: FrequentVisitor,
  units: Unit[],
  options: { withUnit?: boolean; onlyApprovedPlates?: boolean } = {},
): FrequentVisitorItem & { searchText: string } {
  const unitLabel = units.find((unit) => unit.id === visitor.unitId)?.label ?? visitor.unitId;
  return {
    id: visitor.id,
    name: frequentVisitorName(visitor),
    unitLabel: options.withUnit ? unitLabel : undefined,
    pending: visitor.status === "pending",
    statusLabel: frequentStatusLabels[visitor.status],
    details: frequentVisitorSummary({ ...visitor, plates: [] }),
    plates: visitor.plates
      .filter((plate) => plate.approved || !options.onlyApprovedPlates)
      .map((plate) => ({ id: plate.id, label: formatPlate(plate.plate), approved: plate.approved })),
    reviewNote: visitor.reviewNote,
    awaitsReview: awaitsReview(visitor),
    searchText: frequentSearchText(visitor, unitLabel),
  };
}
