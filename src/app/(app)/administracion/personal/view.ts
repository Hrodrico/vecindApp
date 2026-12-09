import { formatMoment } from "@/lib/datetime";
import { formatRut } from "@/lib/rut";
import type { PersonFormFields } from "@/lib/residents";
import { DEFAULT_BOOTH_TERM, roleLabel, type BoothTerm } from "@/lib/booth-terms";
import { site } from "@/lib/site";
import { newStaffRoles, parseStaff, signInStatus, staffRoles } from "@/lib/staff";
import type { Person, Resident, ResidentRole, Unit } from "@/types/content";
import type { Option } from "@/components/residents/types";
import type { SignInListItem } from "@/components/staff/SignInList";
import type { StaffItem } from "@/components/staff/StaffCard";
import type { SignInItem } from "@/components/staff/types";

/** Convierte la sección Personal en lo que muestran los componentes. */

export const STAFF_HREF = "/administracion/personal";

function signInItem(person: Person, lastSignIns: Record<string, string>, now: Date): SignInItem {
  const status = signInStatus(person, lastSignIns);
  if (status.kind === "signed-in")
    return { label: `Último ingreso: ${formatMoment(status.at, now, site.locale, site.timeZone)}`, signedIn: true };
  return { label: status.kind === "never" ? "Nunca ha ingresado" : "Sin correo: no puede ingresar", signedIn: false };
}

const emptyFields: PersonFormFields = { name: "", email: "", phone: "", rut: "", foreignDocument: "", role: "" };

const contact = (person: Person) => [person.email ?? "Sin correo", person.phone].filter(Boolean).join(" · ");

/** Perfiles que se ofrecen: al agregar, conserjería o administración; al editar, los que `parseStaff` acepta. */
export function staffRoleOptions(actor: Resident, current?: Person, term: BoothTerm = DEFAULT_BOOTH_TERM): Option[] {
  const offered = current
    ? staffRoles.filter((role) => parseStaff({ ...emptyFields, name: current.name, role }, actor, current).ok)
    : newStaffRoles;
  return offered.map((role: ResidentRole) => ({ value: role, label: roleLabel(role, term) }));
}

export function staffItem(
  person: Person,
  actor: Resident,
  lastSignIns: Record<string, string>,
  now: Date,
  term: BoothTerm = DEFAULT_BOOTH_TERM,
): StaffItem {
  const isSelf = person.id === actor.id;
  return {
    id: person.id,
    name: person.name,
    roleLabel: roleLabel(person.role, term),
    contact: contact(person),
    signIn: signInItem(person, lastSignIns, now),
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
      : person.role === "superadmin"
        ? "Otro super administrador se cambia por SQL."
        : undefined,
    isSelf,
  };
}

/** Comité y encargados de eventos: perfil, viviendas y último ingreso. */
export function committeeItems(
  people: Person[],
  units: Unit[],
  lastSignIns: Record<string, string>,
  now: Date,
  term: BoothTerm = DEFAULT_BOOTH_TERM,
): SignInListItem[] {
  return people.map((person) => ({
    id: person.id,
    name: person.name,
    detail: [
      roleLabel(person.role, term),
      ...person.memberships.map((m) => units.find((unit) => unit.id === m.unitId)?.label ?? "Vivienda"),
    ].join(" · "),
    signIn: signInItem(person, lastSignIns, now),
  }));
}
