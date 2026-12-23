import type { CommitteeForm, CommitteePosition } from "@/types/site";
import type { CommitteeMember, Contact } from "@/types/content";

/**
 * * Cargos del comité: la administración elige el cargo (el id de la config) y cada integrante elige en Mi Perfil
 * * cómo aparece, en masculino o femenino. Sin elegir, el nombre neutro del cargo ("Presidente/a"): la app no adivina
 * * por el nombre ni guarda el sexo de nadie.
 */
export const COMMITTEE_FORMS: readonly CommitteeForm[] = ["male", "female"];

export type CommitteePositionOption = { value: string; label: string };

/** Opciones de la lista "Cargo" de la administración: una por cargo, con su nombre neutro, en el orden de la config. */
export function committeePositionOptions(positions: readonly CommitteePosition[]): CommitteePositionOption[] {
  return positions.map((position) => ({ value: position.id, label: position.label }));
}

function findPosition(value: string | undefined, positions: readonly CommitteePosition[]) {
  const index = value ? positions.findIndex((position) => position.id === value) : -1;
  return index === -1 ? null : { index, position: positions[index] };
}

/** Nombre del cargo para mostrar, en la forma que eligió la persona; sin cargo o con uno que ya no existe, nada. */
export function committeePositionLabel(
  value: string | undefined,
  positions: readonly CommitteePosition[],
  form?: CommitteeForm,
): string | undefined {
  const found = findPosition(value, positions)?.position;
  if (!found) return undefined;
  return (form && found.forms?.[form]) || found.label;
}

/**
 * Opciones de "Cómo se escribe tu cargo" en Mi Perfil: cada forma del cargo y el nombre neutro (vacío). Sin cargo,
 * o si el cargo no tiene formas, no hay nada que elegir.
 */
export function committeeFormOptions(
  value: string | undefined,
  positions: readonly CommitteePosition[],
): CommitteePositionOption[] {
  const found = findPosition(value, positions)?.position;
  if (!found?.forms) return [];
  const forms = found.forms;
  return [...COMMITTEE_FORMS.map((form) => ({ value: form, label: forms[form] })), { value: "", label: found.label }];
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

/** Valida la forma que elige la persona: vacío es el nombre neutro (`null`). */
export function parseCommitteeForm(value: string): { ok: true; form: CommitteeForm | null } | { ok: false } {
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, form: null };
  const form = COMMITTEE_FORMS.find((option) => option === trimmed);
  return form ? { ok: true, form } : { ok: false };
}

/**
 * Integrantes del comité como contactos del directorio: en el orden de los cargos de la config (presidencia
 * primero) y, con el mismo cargo o sin cargo, por nombre. Los sin cargo van al final.
 */
export function committeeContacts(
  members: readonly CommitteeMember[],
  positions: readonly CommitteePosition[],
): Contact[] {
  const rank = (value?: string) => findPosition(value, positions)?.index ?? positions.length;
  return members
    .toSorted((a, b) => rank(a.position) - rank(b.position) || a.name.localeCompare(b.name, "es"))
    .map((member) => ({
      id: member.personId,
      name: member.name,
      role: committeePositionLabel(member.position, positions, member.form),
      unitLabel: member.unitLabel,
      phone: member.phone,
    }));
}
