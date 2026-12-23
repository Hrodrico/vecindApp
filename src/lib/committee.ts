import type { CommitteePosition } from "@/types/site";
import type { CommitteeMember, Contact } from "@/types/content";

/**
 * * Cargos del comité: el id de un cargo de la config, con ":f" si se muestra en femenino ("president:f" →
 * * "Presidenta"). La base guarda ese valor en `people.committee_position` y solo revisa su formato.
 */
const FEMALE = ":f";

export type CommitteePositionOption = { value: string; label: string };

/** Opciones de la lista "Cargo", en el orden de la config: cada cargo y, si la tiene, su forma en femenino. */
export function committeePositionOptions(positions: readonly CommitteePosition[]): CommitteePositionOption[] {
  return positions.flatMap((position) => [
    { value: position.id, label: position.label },
    ...(position.femaleLabel ? [{ value: `${position.id}${FEMALE}`, label: position.femaleLabel }] : []),
  ]);
}

function findPosition(value: string, positions: readonly CommitteePosition[]) {
  const female = value.endsWith(FEMALE);
  const id = female ? value.slice(0, -FEMALE.length) : value;
  const index = positions.findIndex((position) => position.id === id);
  const position = positions[index];
  if (!position || (female && !position.femaleLabel)) return null;
  return { index, label: female ? position.femaleLabel : position.label };
}

/** Nombre del cargo para mostrar; sin cargo o con uno que ya no está en la config, nada. */
export function committeePositionLabel(
  value: string | undefined,
  positions: readonly CommitteePosition[],
): string | undefined {
  return value ? findPosition(value, positions)?.label : undefined;
}

/** Valida el cargo que llega del formulario: vacío es "sin cargo" (`null`). */
export function parseCommitteePosition(
  value: string,
  positions: readonly CommitteePosition[],
): { ok: true; position: string | null } | { ok: false } {
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, position: null };
  return findPosition(trimmed, positions) ? { ok: true, position: trimmed } : { ok: false };
}

/**
 * Integrantes del comité como contactos del directorio: en el orden de los cargos de la config (presidencia
 * primero) y, con el mismo cargo o sin cargo, por nombre. Los sin cargo van al final.
 */
export function committeeContacts(
  members: readonly CommitteeMember[],
  positions: readonly CommitteePosition[],
): Contact[] {
  const rank = (value?: string) =>
    value ? (findPosition(value, positions)?.index ?? positions.length) : positions.length;
  return members
    .toSorted((a, b) => rank(a.position) - rank(b.position) || a.name.localeCompare(b.name, "es"))
    .map((member) => ({
      id: member.personId,
      name: member.name,
      role: committeePositionLabel(member.position, positions),
      unitLabel: member.unitLabel,
      phone: member.phone,
    }));
}
