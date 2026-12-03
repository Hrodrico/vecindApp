import { canAssignRole, parsePerson, type ParsedPerson, type PersonFormFields } from "@/lib/residents";
import { requiresUnit, roles } from "@/lib/roles";
import type { Person, ResidentRole } from "@/types/content";

/**
 * Reglas de la sección Personal (solo el super administrador): las cuentas que no son de vecinos
 * (conserjería, administración y super administrador) y si el personal y el comité ya ingresan a la app.
 * * La base vuelve a exigirlo: solo el super administrador toca cuentas de personal (`guard_people_changes`).
 */

/** Perfiles de la sección: los que no viven necesariamente en el condominio. */
export const staffRoles: ResidentRole[] = roles.filter((role) => !requiresUnit(role));

/** Perfiles que se ofrecen al agregar personal; otro super administrador se crea a propósito, por SQL. */
export const newStaffRoles: ResidentRole[] = ["concierge", "admin"];

/** El comité y quien publica en el muro: se mantienen en Vecinos, aquí solo se ve si ya ingresan. */
export const committeeRoles: ResidentRole[] = ["committee", "events"];

const byRoleThenName = (a: Person, b: Person) =>
  roles.indexOf(a.role) - roles.indexOf(b.role) || a.name.localeCompare(b.name, "es");

/** Personal activo, por perfil (conserjería, administración, super administrador) y nombre. */
export function activeStaff(people: Person[]): Person[] {
  return people.filter((person) => person.active && staffRoles.includes(person.role)).toSorted(byRoleThenName);
}

/** Personal dado de baja, para reactivarlo. */
export function inactiveStaff(people: Person[]): Person[] {
  return people.filter((person) => !person.active && staffRoles.includes(person.role)).toSorted(byRoleThenName);
}

/** Comité y encargados de eventos activos. */
export function committeeMembers(people: Person[]): Person[] {
  return people.filter((person) => person.active && committeeRoles.includes(person.role)).toSorted(byRoleThenName);
}

/** Si ya ingresó: nunca sin correo (no puede), nunca con correo (aún no) o la fecha del último ingreso. */
export type SignInStatus = { kind: "no-email" } | { kind: "never" } | { kind: "signed-in"; at: Date };

export function signInStatus(person: Pick<Person, "id" | "email">, lastSignIns: Record<string, string>): SignInStatus {
  const at = lastSignIns[person.id];
  if (at) return { kind: "signed-in", at: new Date(at) };
  return person.email ? { kind: "never" } : { kind: "no-email" };
}

/**
 * Valida una cuenta de personal: los datos como cualquier persona (`parsePerson`) y un perfil de personal
 * que `actor` pueda dejarle. Al crearla, solo conserjería o administración; en la app nadie pasa a ser
 * ni deja de ser super administrador (se hace a propósito, por SQL).
 */
export function parseStaff(
  fields: PersonFormFields,
  actor: { id: string; role: ResidentRole },
  target?: { id: string; role: ResidentRole },
): ParsedPerson {
  const parsed = parsePerson(fields);
  if (!parsed.ok) return parsed;
  const role = parsed.input.role;
  const allowed = target
    ? staffRoles.includes(role) &&
      canAssignRole(actor, target, role) &&
      (role === "superadmin") === (target.role === "superadmin")
    : actor.role === "superadmin" && newStaffRoles.includes(role);
  if (!allowed) {
    const message = "No puedes asignar ese perfil.";
    return { ok: false, message, fieldErrors: { role: message } };
  }
  return parsed;
}
