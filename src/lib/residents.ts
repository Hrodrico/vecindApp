import { z } from "zod";
import {
  documentSchema,
  optionalEmailSchema,
  optionalMobileSchema,
  personNameSchema,
  REQUIRED_MESSAGE,
  requiredEnum,
} from "@/lib/form-schemas";
import { can, requiresUnit, roles, committeeCan, type Actor } from "@/lib/roles";
import { normalizeSearch } from "@/lib/search";
import { shortName } from "@/lib/wall";
import type {
  Resident,
  Membership,
  Person,
  PersonInput,
  ResidentRole,
  SecureLoginUsage,
  Unit,
  UnitRelation,
  Vehicle,
} from "@/types/content";

/**
 * Reglas de la mantención de vecinos (administración y super administrador): agrupar por vivienda,
 * marcar las arrendadas, validar a una persona y decidir quién puede asignar qué perfil.
 * * La base vuelve a exigir los perfiles (trigger `guard_people_changes`): esto es para la interfaz y el servidor.
 */

export const relationLabels: Record<UnitRelation, string> = {
  owner: "Propietario",
  owner_spouse: "Cónyuge",
  tenant: "Arrendatario",
  other: "Residente",
};

/**
 * Nombre corto de una persona, para elegirla o avisarle. Si en su casa vive otra con el mismo nombre corto (ej:
 * padre e hijo), va el completo: con el corto no se sabría cuál de las dos es.
 */
export function householdName(person: Person, people: Person[]): string {
  const name = shortName(person.name);
  const units = new Set(person.memberships.map((m) => m.unitId));
  const repeated = people.some(
    (other) =>
      other.id !== person.id &&
      other.active &&
      other.memberships.some((m) => units.has(m.unitId)) &&
      shortName(other.name) === name,
  );
  return repeated ? person.name : name;
}

export const relations = Object.keys(relationLabels) as UnitRelation[];

/** Perfiles de vecinos (con vivienda) que administración puede asignar; el personal solo lo asigna el super administrador. */
const neighborRoles = roles.filter(requiresUnit);

/** Perfiles que `actor` puede asignar. */
export function assignableRoles(actor: ResidentRole): ResidentRole[] {
  if (actor === "superadmin") return roles;
  if (actor === "admin") return neighborRoles;
  return [];
}

/**
 * ¿Puede `actor` dejar a `target` con el perfil `role`? Sin cambio, siempre. Nadie cambia su propio
 * perfil (ni se lo sube ni se deja sin acceso), y solo se pasa entre perfiles que `actor` puede asignar.
 */
export function canAssignRole(
  actor: { id: string; role: ResidentRole },
  target: { id: string; role: ResidentRole },
  role: ResidentRole,
): boolean {
  if (role === target.role) return true;
  if (actor.id === target.id) return false;
  const allowed = assignableRoles(actor.role);
  return allowed.includes(role) && allowed.includes(target.role);
}

/** Persona de una vivienda con su relación con ella. */
export type UnitPerson = Omit<Person, "memberships"> & { relation: UnitRelation };

/** Vivienda con sus personas activas y sus patentes. */
export type NeighborUnit = { unit: Unit; people: UnitPerson[]; vehicles: Vehicle[]; rented: boolean };

const relationOrder = (relation: UnitRelation) => relations.indexOf(relation);

/**
 * Agrupa por vivienda a las personas activas y las patentes. Una vivienda es arrendada si vive en ella
 * un arrendatario activo: son las que más cambian de residentes, patentes y visitas frecuentes.
 */
export function neighborUnits(units: Unit[], people: Person[], vehicles: Vehicle[]): NeighborUnit[] {
  return units.map((unit) => {
    const members = people
      .filter((person) => person.active)
      .flatMap(({ memberships, ...person }) => {
        const membership = memberships.find((m) => m.unitId === unit.id);
        return membership ? [{ ...person, relation: membership.relation }] : [];
      })
      .toSorted((a, b) => relationOrder(a.relation) - relationOrder(b.relation) || a.name.localeCompare(b.name, "es"));
    return {
      unit,
      people: members,
      vehicles: vehicles
        .filter((vehicle) => vehicle.unitId === unit.id)
        .toSorted((a, b) => a.plate.localeCompare(b.plate)),
      rented: Boolean(unit.rented) || members.some((person) => person.relation === "tenant"),
    };
  });
}

/**
 * Vecinos activos sin vivienda (ej: se quitó la última): quedan a la vista para asignarles una.
 * * Solo perfiles de vecinos: el personal y el super administrador pueden no vivir en el condominio.
 */
export function peopleWithoutUnit(people: Person[]): Person[] {
  return people.filter((person) => person.active && requiresUnit(person.role) && person.memberships.length === 0);
}

/** Vecinos dados de baja, para reactivarlos si vuelven. El personal y el super administrador se manejan aparte. */
export function inactiveNeighbors(people: Person[]): Person[] {
  return people
    .filter((person) => !person.active && requiresUnit(person.role))
    .toSorted((a, b) => a.name.localeCompare(b.name, "es"));
}

/** Texto buscable de una vivienda (para `matchesSearch`): vivienda, nombres, correos, teléfonos y patentes. */
export function neighborSearchText(neighbor: NeighborUnit): string {
  return normalizeSearch(
    [
      neighbor.unit.label,
      ...neighbor.people.flatMap((person) => [person.name, person.email ?? "", person.phone?.replace(/\D/g, "") ?? ""]),
      ...neighbor.vehicles.map((vehicle) => vehicle.plate),
    ].join(" "),
  );
}

/**
 * Quién agrega y quita patentes de cualquier vivienda: la administración y el super administrador, y el
 * comité si la administración encendió "El comité edita patentes".
 */
/**
 * ! Titulares de la vivienda: propietario, cónyuge o arrendatario. Piden visitas frecuentes y mantienen
 * ! sus patentes desde Mi Perfil; un residente no (puede ser un hijo menor de edad). La base repite la
 * ! regla en is_unit_holder().
 */
const holderRelations: readonly UnitRelation[] = ["owner", "owner_spouse", "tenant"];

export function isUnitHolder(relation: UnitRelation | undefined): boolean {
  return relation !== undefined && holderRelations.includes(relation);
}

/** ¿Vive ahí? El dueño (y su cónyuge) de una casa arrendada, no: sigue registrado solo como propietario. */
export function livesInUnit(relation: UnitRelation, rented: boolean): boolean {
  return !rented || (relation !== "owner" && relation !== "owner_spouse");
}

/** Cada persona solo con las viviendas donde vive: a quién se le entrega, avisa o llama por algo de la casa. */
export function livingPeople(people: Person[], units: Pick<Unit, "id" | "rented">[]): Person[] {
  const rented = new Set(units.filter((unit) => unit.rented).map((unit) => unit.id));
  return people.map((person) => ({
    ...person,
    memberships: person.memberships.filter((m) => livesInUnit(m.relation, rented.has(m.unitId))),
  }));
}

/**
 * Cuando alguien deja la casa (se muda o se va del condominio), qué pasa con los vehículos y las mascotas, que son de
 * la casa. `preset`: lo que corresponde; sin valor, no se sabe (queda otro titular: puede ser su pareja o quien llega).
 * `choose`: alguien se queda, así que se puede elegir (ej: una separación).
 */
export type HouseholdLeaving = { preset?: "all" | "none"; choose: boolean };

export function householdLeaving(relation: UnitRelation, staying: UnitRelation[], rented: boolean): HouseholdLeaving {
  if (!livesInUnit(relation, rented)) return { preset: "none", choose: false };
  const living = staying.filter((r) => livesInUnit(r, rented));
  if (!living.length) return { preset: "all", choose: false };
  if (!isUnitHolder(relation)) return { preset: "none", choose: true };
  return living.some(isUnitHolder) ? { choose: true } : { preset: "all", choose: true };
}

/** Los ids que se van según lo elegido ("all", "none" o "some" con sus casillas); null si falta elegir. */
export function pickBelongings(
  { preset, choose }: HouseholdLeaving,
  house: { vehicleIds: string[]; petIds: string[] },
  answer: { household: string; vehicleIds: string[]; petIds: string[] },
): { vehicleIds: string[]; petIds: string[] } | null {
  const none = { vehicleIds: [], petIds: [] };
  if (!house.vehicleIds.length && !house.petIds.length) return none;
  const picked = choose ? answer.household : preset;
  if (picked === "all") return house;
  if (picked === "none") return none;
  if (picked !== "some") return null;
  const some = {
    vehicleIds: house.vehicleIds.filter((id) => answer.vehicleIds.includes(id)),
    petIds: house.petIds.filter((id) => answer.petIds.includes(id)),
  };
  return some.vehicleIds.length || some.petIds.length ? some : null;
}

/** "1 vehículo y 2 mascotas"; vacío si la casa no tiene. */
export function householdText(vehicles: number, pets: number): string {
  return [
    vehicles > 0 && (vehicles === 1 ? "1 vehículo" : `${vehicles} vehículos`),
    pets > 0 && (pets === 1 ? "1 mascota" : `${pets} mascotas`),
  ]
    .filter(Boolean)
    .join(" y ");
}

/** Qué ingreso seguro tiene una persona, para el aviso de restablecerlo: "app de códigos y 2 passkeys". */
export function secureLoginText({ totp, passkeys }: { totp: boolean; passkeys: number }): string | undefined {
  const parts = [totp && "app de códigos", passkeys > 0 && (passkeys === 1 ? "1 passkey" : `${passkeys} passkeys`)];
  const text = parts.filter(Boolean).join(" y ");
  return text || undefined;
}

/**
 * Aviso antes de apagar una opción de ingreso, con cuántas personas la usan. Al apagarla vuelven al código
 * del correo; lo que configuraron se conserva y vuelve a funcionar solo si se enciende de nuevo.
 */
export function secureLoginOffNotice(key: "loginPasskey" | "loginTotp", usage: SecureLoginUsage): string {
  const again = "Si la vuelves a encender, todo vuelve a funcionar sin que tengan que configurar nada.";
  if (key === "loginTotp") {
    const count = usage.totp;
    if (count === 0) return "Nadie usa la app de códigos todavía. ¿Apagarla?";
    const who = count === 1 ? "1 persona la usa" : `${count} personas la usan`;
    return `${who}: al entrar ya no se les pedirá el código de la app, solo el del correo. ${again} ¿Apagarla?`;
  }
  const count = usage.passkeys;
  if (count === 0) return "Nadie tiene una passkey todavía. ¿Apagarla?";
  const who = count === 1 ? "1 persona tiene" : `${count} personas tienen`;
  return `${who} passkey: volverán a entrar con el código del correo. ${again} ¿Apagarla?`;
}

/** Celular que la persona cambia en Mi Perfil: obligatorio (conserjería lo usa para avisarle), "9 1234 5678". */
export function parseOwnPhone(value: string): { ok: true; phone: string } | { ok: false; message: string } {
  if (!value.trim()) return { ok: false, message: REQUIRED_MESSAGE };
  const parsed = optionalMobileSchema.safeParse(value);
  if (!parsed.success || !parsed.data)
    return { ok: false, message: parsed.error?.issues[0]?.message ?? REQUIRED_MESSAGE };
  return { ok: true, phone: parsed.data };
}

export function canManagePlates(actor: Actor): boolean {
  return can(actor, "residents:manage") || committeeCan(actor, "committeeVehicles");
}

/** Vivienda con el nombre corto de quienes viven ahí y sus patentes: lo que ve el comité. */
export type PlateUnit = { unit: Unit; names: string[]; vehicles: Vehicle[] };

/** Agrupa nombres cortos y patentes por vivienda, en el orden de las viviendas. */
export function plateUnits(units: Unit[], names: { unitId: string; name: string }[], vehicles: Vehicle[]): PlateUnit[] {
  return units.map((unit) => ({
    unit,
    names: names.filter((n) => n.unitId === unit.id).map((n) => n.name),
    vehicles: vehicles.filter((v) => v.unitId === unit.id).toSorted((a, b) => a.plate.localeCompare(b.plate)),
  }));
}

export function plateSearchText({ unit, names, vehicles }: PlateUnit): string {
  return normalizeSearch([unit.label, ...names, ...vehicles.map((vehicle) => vehicle.plate)].join(" "));
}

/** `rut`: RUT o, con `foreignDocument` ("on"), el pasaporte o documento de una persona extranjera. */
export type PersonFormFields = {
  name: string;
  email: string;
  phone: string;
  rut: string;
  foreignDocument: string;
  role: string;
};
export type PersonField = keyof PersonFormFields;
export type PersonFieldErrors = Partial<Record<PersonField, string>>;
export type ParsedPerson =
  { ok: true; input: PersonInput } | { ok: false; message: string; fieldErrors: PersonFieldErrors };

export const MAX_PERSON_NAME = 100;

export const personSchema = z.object({
  name: personNameSchema("nombre", MAX_PERSON_NAME),
  email: optionalEmailSchema,
  phone: optionalMobileSchema,
  role: requiredEnum(roles as [ResidentRole, ...ResidentRole[]], "Elige un perfil."),
});

/**
 * Valida y normaliza los datos de una persona; devuelve el error de cada campo para marcarlo en rojo.
 * * El documento es opcional: RUT chileno o, si es extranjera sin RUT, su pasaporte (nunca los dos).
 */
export function parsePerson(fields: PersonFormFields): ParsedPerson {
  const parsed = personSchema.safeParse(fields);
  const document = documentSchema(fields.foreignDocument === "on", false).safeParse(fields.rut);
  const fieldErrors: PersonFieldErrors = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as PersonField | undefined;
      if (field && !fieldErrors[field]) fieldErrors[field] = issue.message;
    }
  }
  if (!document.success) fieldErrors.rut = document.error.issues[0]?.message;
  if (!parsed.success || !document.success)
    return { ok: false, message: Object.values(fieldErrors)[0] ?? "Revisa los datos.", fieldErrors };
  return { ok: true, input: { ...parsed.data, ...document.data } };
}

export function parseRelation(value: string): UnitRelation | null {
  return relations.includes(value as UnitRelation) ? (value as UnitRelation) : null;
}

/** La vivienda de destino de una mudanza debe existir y ser otra. */
export function isValidMove(memberships: Membership[], from: string, to: string, unitIds: string[]): boolean {
  return (
    from !== to &&
    unitIds.includes(to) &&
    memberships.some((m) => m.unitId === from) &&
    !memberships.some((m) => m.unitId === to)
  );
}

/**
 * Quién restablece el ingreso seguro de quién (perdió el celular): la administración, a los vecinos; el
 * super administrador, a todos. Nadie a sí mismo (lo hace en Mi Perfil). La base repite la regla en
 * can_reset_secure_login().
 */
export function canResetSecureLogin(
  actor: { id: string; role: ResidentRole },
  target: { id: string; role: ResidentRole },
): boolean {
  if (actor.id === target.id) return false;
  if (actor.role === "superadmin") return true;
  return actor.role === "admin" && requiresUnit(target.role);
}

/**
 * A quién se puede bloquear: solo a vecinos (vecino, comité, encargado de eventos). Al personal se le da de baja
 * en Equipo, que también es solo del super administrador. La base repite la regla en guard_blocked_people().
 */
export function canBeBlocked(role: ResidentRole): boolean {
  return requiresUnit(role);
}

/** Quién bloquea a quién: solo el super administrador (`people:block`), a un vecino y nunca a sí mismo. */
export function canBlock(
  actor: { id: string; role: ResidentRole },
  target: { id: string; role: ResidentRole },
): boolean {
  return actor.id !== target.id && can(actor, "people:block") && canBeBlocked(target.role);
}

/**
 * Una vivienda se marca bloqueada solo si todas las personas que viven en ella (activas) lo están: el bloqueo es
 * de la persona, así que una cónyuge o un residente sin conflicto mantiene la casa sin marcar. Sin personas, no.
 */
export function unitFullyBlocked(people: { id: string }[], blocked: readonly string[]): boolean {
  return people.length > 0 && people.every((person) => blocked.includes(person.id));
}

/** Lo que se le responde a una persona bloqueada que intenta comentar, dar me gusta o apoyar (igual que la base). */
export const BLOCKED_MESSAGE = "Tu cuenta tiene acceso limitado: no puedes comentar ni reaccionar.";
/** Lo mismo para el dueño que arrendó su casa (reject_absent_owner() en la base). */
export const ABSENT_OWNER_MESSAGE = "Tu casa está arrendada: puedes informarte, pero no participar.";

/** Por qué esta persona lee sin comentar ni reaccionar; nada si puede hacerlo. */
export function mutedMessage(resident: Pick<Resident, "role" | "blocked" | "absentOwner">): string | undefined {
  if (resident.blocked) return BLOCKED_MESSAGE;
  return resident.absentOwner && resident.role === "resident" ? ABSENT_OWNER_MESSAGE : undefined;
}
