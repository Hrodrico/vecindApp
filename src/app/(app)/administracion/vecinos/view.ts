import { formatPlate } from "@/lib/plate";
import { formatRut } from "@/lib/rut";
import {
  assignableRoles,
  canAssignRole,
  neighborSearchText,
  relationLabels,
  relations,
  type NeighborUnit,
  type UnitPerson,
  unitFullyBlocked,
} from "@/lib/residents";
import { requiresUnit, roleLabels } from "@/lib/roles";
import type { Resident, ResidentRole, Unit } from "@/types/content";
import type { NeighborUnitItem } from "@/components/residents/NeighborDirectory";
import type { UnitPersonItem } from "@/components/residents/UnitPersonCard";
import type { Option } from "@/components/residents/types";

/** Convierte la mantención de vecinos en lo que muestran los componentes. */

export const NEIGHBORS_HREF = "/administracion/vecinos";
export const neighborUnitHref = (unitId: string) => `${NEIGHBORS_HREF}/${unitId}`;

/** Correo y teléfono; sin correo, el aviso de que no puede ingresar. */
function contact(person: Pick<UnitPerson, "email" | "phone">): string {
  return [person.email ?? "Sin correo: no puede ingresar", person.phone].filter(Boolean).join(" · ");
}

/** El chip de perfil solo cuando no es vecino: "Encargado de eventos", "Comité" o "Comité · Responsable". */
function roleChip({ role, committeeResponsible }: Pick<UnitPerson, "role" | "committeeResponsible">) {
  if (role === "resident") return undefined;
  return role === "committee" && committeeResponsible ? `${roleLabels[role]} · Responsable` : roleLabels[role];
}

/** `blocked`: ids de las personas bloqueadas (solo los recibe el super administrador; al resto, vacío). */
export function neighborUnitItems(neighbors: NeighborUnit[], blocked: readonly string[] = []): NeighborUnitItem[] {
  return neighbors.map((neighbor) => ({
    id: neighbor.unit.id,
    label: neighbor.unit.label,
    href: neighborUnitHref(neighbor.unit.id),
    rented: neighbor.rented,
    exterior: neighbor.unit.exterior,
    blocked: unitFullyBlocked(neighbor.people, blocked),
    people: neighbor.people.map((person) => ({
      id: person.id,
      name: person.name,
      relationLabel: relationLabels[person.relation],
      roleLabel: roleChip(person),
      contact: contact(person),
      blocked: blocked.includes(person.id),
    })),
    plates: neighbor.vehicles.map((vehicle) => formatPlate(vehicle.plate)),
    searchText: neighborSearchText(neighbor),
  }));
}

export const relationOptions: Option[] = relations.map((relation) => ({
  value: relation,
  label: relationLabels[relation],
}));

/** Perfiles que se ofrecen en esta pantalla: los de vecinos que `actor` puede asignar (más el actual, si es otro). */
export function roleOptions(actor: Resident, current?: ResidentRole): Option[] {
  const offered = assignableRoles(actor.role).filter(requiresUnit);
  const all = current && !offered.includes(current) ? [current, ...offered] : offered;
  return all.map((role) => ({ value: role, label: roleLabels[role] }));
}

export function unitPersonItem(person: UnitPerson, actor: Resident): UnitPersonItem {
  const isSelf = person.id === actor.id;
  const locked = !assignableRoles(actor.role)
    .filter(requiresUnit)
    .some((role) => canAssignRole(actor, person, role) && role !== person.role);
  return {
    id: person.id,
    name: person.name,
    relation: person.relation,
    relationLabel: relationLabels[person.relation],
    roleLabel: roleChip(person),
    contact: contact(person),
    fields: {
      name: person.name,
      email: person.email ?? "",
      phone: person.phone ?? "",
      // * Extranjera sin RUT: su documento va en el mismo campo, con la casilla marcada.
      rut: person.rut ? formatRut(person.rut) : (person.foreignId ?? ""),
      foreignDocument: person.foreignId ? "on" : "",
      role: person.role,
    },
    roleLockedReason: isSelf
      ? "No puedes cambiar tu propio perfil."
      : locked
        ? "Solo el super administrador cambia este perfil."
        : undefined,
    isSelf,
  };
}

/** Viviendas a las que se puede mudar una persona: todas menos donde ya está. */
export function moveOptions(units: Unit[], memberships: string[]): Option[] {
  return units.filter((unit) => !memberships.includes(unit.id)).map((unit) => ({ value: unit.id, label: unit.label }));
}
