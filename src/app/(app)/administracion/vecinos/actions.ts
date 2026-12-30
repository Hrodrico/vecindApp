"use server";

import { refresh, revalidatePath } from "next/cache";
import {
  addVehicle,
  createPerson,
  deleteVehicle,
  getPeople,
  getUnits,
  getVehicles,
  getPets,
  movePerson,
  removeMembership,
  retirePerson,
  setMembership,
  setPersonActive,
  setPersonBlocked,
  setUnitExterior,
  updatePerson,
  type ChangeResult,
} from "@/lib/data";
import { plateSchema } from "@/lib/form-schemas";
import { formatPlate } from "@/lib/plate";
import {
  canAssignRole,
  canBlock,
  householdDeparture,
  householdText,
  isValidMove,
  parsePerson,
  parseRelation,
} from "@/lib/residents";
import { can, isStaff, requiresUnit } from "@/lib/roles";
import { getSession } from "@/lib/session";
import type { Membership, Person, Resident } from "@/types/content";
import type { ResidentFormState } from "@/components/residents/types";
import { NEIGHBORS_HREF } from "./view";

/**
 * * Mantención de vecinos: solo administración y super administrador (`residents:manage`). Cada acción
 * * vuelve a validar la sesión y las reglas de lib/residents.ts; con Supabase, la base las exige otra vez
 * * (RLS y el trigger guard_people_changes).
 */

const forbidden: ResidentFormState = { status: "error", message: "Tu perfil no puede administrar vecinos." };
const notFound: ResidentFormState = { status: "error", message: "La persona ya no existe. Recarga la página." };

async function manager(): Promise<Resident | null> {
  const { resident } = await getSession();
  return can(resident, "residents:manage") ? resident : null;
}

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "");

/** Una cuenta de personal solo la toca el super administrador (en esta pantalla, además, no aparecen). */
async function editablePerson(actor: Resident, personId: string): Promise<Person | null> {
  const person = (await getPeople()).find((p) => p.id === personId);
  if (!person || (isStaff(person.role) && actor.role !== "superadmin")) return null;
  return person;
}

/**
 * ! revalidatePath además de refresh(): con refresh() solo, la página no volvía a leer los datos (igual
 * ! que en el mantenedor de etiquetas del muro). Revalida el listado y cada vivienda.
 */
function done(result: ChangeResult, message: string): ResidentFormState {
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath(NEIGHBORS_HREF, "layout");
  refresh();
  return { status: "success", message };
}

/** Agrega una persona a una vivienda (`intent=create`) o edita sus datos y su relación con ella (`intent=update`). */
export async function savePersonAction(_prev: ResidentFormState, formData: FormData): Promise<ResidentFormState> {
  const actor = await manager();
  if (!actor) return forbidden;
  const parsed = parsePerson({
    name: field(formData, "name"),
    email: field(formData, "email"),
    phone: field(formData, "phone"),
    rut: field(formData, "rut"),
    foreignDocument: field(formData, "foreignDocument"),
    role: field(formData, "role"),
  });
  if (!parsed.ok) return { status: "error", message: parsed.message, fieldErrors: parsed.fieldErrors };
  const relation = parseRelation(field(formData, "relation"));
  if (!relation) return { status: "error", message: "Elige la relación con la vivienda." };
  const unit = (await getUnits()).find((u) => u.id === field(formData, "unitId"));
  if (!unit) return { status: "error", message: "La vivienda no existe." };
  const input = parsed.input;
  const roleError: ResidentFormState = {
    status: "error",
    message: "No puedes asignar ese perfil.",
    fieldErrors: { role: "No puedes asignar ese perfil." },
  };

  if (field(formData, "intent") === "create") {
    // * Aquí solo perfiles de vecinos: el personal no vive en el condominio.
    if (!requiresUnit(input.role) || !canAssignRole(actor, { id: "", role: "resident" }, input.role)) return roleError;
    return done(await createPerson(input, { unitId: unit.id, relation }), `${input.name} quedó en ${unit.label}.`);
  }

  const person = await editablePerson(actor, field(formData, "personId"));
  if (!person) return notFound;
  if (!canAssignRole(actor, person, input.role) || (input.role !== person.role && !requiresUnit(input.role)))
    return roleError;
  const updated = await updatePerson(person.id, input);
  if (!updated.ok) return { status: "error", message: updated.message };
  const membership = person.memberships.find((m) => m.unitId === unit.id);
  if (membership && membership.relation !== relation) {
    const linked = await setMembership(person.id, { unitId: unit.id, relation });
    if (!linked.ok) return { status: "error", message: linked.message };
  }
  return done(updated, `Datos de ${input.name} guardados.`);
}

/** Deja en la vivienda a un vecino que quedó sin vivienda. */
export async function assignUnitAction(_prev: ResidentFormState, formData: FormData): Promise<ResidentFormState> {
  const actor = await manager();
  if (!actor) return forbidden;
  const person = await editablePerson(actor, field(formData, "personId"));
  if (!person) return notFound;
  const relation = parseRelation(field(formData, "relation"));
  const unit = (await getUnits()).find((u) => u.id === field(formData, "unitId"));
  if (!relation || !unit) return { status: "error", message: "Elige la vivienda y la relación." };
  return done(await setMembership(person.id, { unitId: unit.id, relation }), `${person.name} quedó en ${unit.label}.`);
}

/** Mudanza dentro del condominio, con todo lo vigente (lo decide el almacenamiento: ver `move_belongings()`). */
export async function movePersonAction(_prev: ResidentFormState, formData: FormData): Promise<ResidentFormState> {
  const actor = await manager();
  if (!actor) return forbidden;
  const person = await editablePerson(actor, field(formData, "personId"));
  if (!person) return notFound;
  const units = await getUnits();
  const from = field(formData, "fromUnitId");
  const to = units.find((u) => u.id === field(formData, "toUnitId"));
  const relation = parseRelation(field(formData, "relation"));
  if (
    !to ||
    !relation ||
    !isValidMove(
      person.memberships,
      from,
      to.id,
      units.map((u) => u.id),
    )
  ) {
    return { status: "error", message: "Elige otra vivienda donde la persona aún no esté." };
  }
  return done(
    await movePerson(person.id, { fromUnitId: from, toUnitId: to.id, relation }),
    `${person.name} se cambió a ${to.label}.`,
  );
}

/** Quita a la persona de una vivienda; sigue en la app (si se fue del condominio, se da de baja). */
export async function removeFromUnitAction(_prev: ResidentFormState, formData: FormData): Promise<ResidentFormState> {
  const actor = await manager();
  if (!actor) return forbidden;
  const person = await editablePerson(actor, field(formData, "personId"));
  if (!person) return notFound;
  if (person.id === actor.id) return { status: "error", message: "No puedes quitarte de tu propia vivienda." };
  return done(
    await removeMembership(person.id, field(formData, "unitId")),
    `${person.name} ya no está en esta vivienda.`,
  );
}

/** `answer`: "leaves" o "stays", si queda otro titular y la app no sabe de quién son (ver `householdDeparture()`). */
async function retire(person: Person, membership: Membership, answer: string): Promise<ResidentFormState> {
  const { unitId, relation } = membership;
  const [people, vehicles, pets] = await Promise.all([getPeople(), getVehicles({ unitId }), getPets({ unitId })]);
  const staying = people
    .filter((p) => p.active && p.id !== person.id)
    .flatMap((p) => p.memberships.filter((m) => m.unitId === unitId).map((m) => m.relation));
  const things = householdText(vehicles.length, pets.length);
  const departure = householdDeparture(relation, staying);
  if (things && departure === "ask" && answer !== "leaves" && answer !== "stays")
    return { status: "error", message: "Indica si los vehículos y las mascotas de la casa salen o se quedan." };
  const household = Boolean(things) && (departure === "leaves" || (departure === "ask" && answer === "leaves"));
  return done(
    await retirePerson(person.id, unitId, household),
    `${person.name} quedó dado de baja.${household ? ` También salieron ${things}.` : ""}`,
  );
}

/** Da de baja (`active=false`) o reactiva a una persona. Nadie se da de baja a sí mismo. */
export async function setPersonActiveAction(_prev: ResidentFormState, formData: FormData): Promise<ResidentFormState> {
  const actor = await manager();
  if (!actor) return forbidden;
  const person = await editablePerson(actor, field(formData, "personId"));
  if (!person) return notFound;
  const active = field(formData, "active") === "true";
  if (!active && person.id === actor.id) return { status: "error", message: "No puedes darte de baja a ti mismo." };
  // * Desde la ficha de su vivienda: los vehículos y las mascotas pueden salir con él.
  const unitId = field(formData, "unitId");
  const membership = person.memberships.find((m) => m.unitId === unitId);
  if (!active && membership) return retire(person, membership, field(formData, "household"));
  return done(
    await setPersonActive(person.id, active),
    active ? `${person.name} está activo de nuevo.` : `${person.name} quedó dado de baja.`,
  );
}

/** Bloquea o desbloquea a un vecino conflictivo: solo el super administrador (la base lo vuelve a exigir). */
export async function setPersonBlockedAction(_prev: ResidentFormState, formData: FormData): Promise<ResidentFormState> {
  const { resident: actor } = await getSession();
  const person = (await getPeople()).find((p) => p.id === field(formData, "personId"));
  if (!person) return notFound;
  if (!canBlock(actor, person)) return { status: "error", message: "Solo el super administrador bloquea a un vecino." };
  const blocked = field(formData, "blocked") === "true";
  return done(
    await setPersonBlocked(person.id, blocked),
    blocked ? `${person.name} quedó bloqueado.` : `${person.name} ya no está bloqueado.`,
  );
}

/** Marca la vivienda como exterior (da a la calle) o interior: el censo de mascotas las filtra. */
export async function setUnitExteriorAction(_prev: ResidentFormState, formData: FormData): Promise<ResidentFormState> {
  const actor = await manager();
  if (!actor) return forbidden;
  const unit = (await getUnits()).find((u) => u.id === field(formData, "unitId"));
  if (!unit) return { status: "error", message: "La vivienda no existe." };
  const exterior = field(formData, "exterior") === "true";
  return done(
    await setUnitExterior(unit.id, exterior),
    `${unit.label} marcada como ${exterior ? "exterior" : "interior"}.`,
  );
}

export async function addVehicleAction(_prev: ResidentFormState, formData: FormData): Promise<ResidentFormState> {
  const actor = await manager();
  if (!actor) return forbidden;
  const unit = (await getUnits()).find((u) => u.id === field(formData, "unitId"));
  if (!unit) return { status: "error", message: "La vivienda no existe." };
  const plate = plateSchema(formData.get("foreign") === "on").safeParse(field(formData, "plate"));
  if (!plate.success) return { status: "error", message: plate.error.issues[0]?.message ?? "La patente no es válida." };
  return done(await addVehicle(unit.id, plate.data), `Patente ${formatPlate(plate.data)} agregada.`);
}

export async function deleteVehicleAction(_prev: ResidentFormState, formData: FormData): Promise<ResidentFormState> {
  const actor = await manager();
  if (!actor) return forbidden;
  const unitId = field(formData, "unitId");
  const vehicle = (await getVehicles({ unitId })).find(
    (v) => v.id === field(formData, "vehicleId") && v.unitId === unitId,
  );
  if (!vehicle) return { status: "error", message: "La patente ya no existe." };
  return done(await deleteVehicle(vehicle.id), `Patente ${formatPlate(vehicle.plate)} eliminada.`);
}
