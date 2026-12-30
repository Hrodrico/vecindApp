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
  setUnitRented,
  updatePerson,
  type ChangeResult,
} from "@/lib/data";
import { plateSchema } from "@/lib/form-schemas";
import { formatPlate } from "@/lib/plate";
import {
  canAssignRole,
  canBlock,
  householdLeaving,
  householdText,
  isValidMove,
  parsePerson,
  parseRelation,
  neighborUnits,
  pickBelongings,
} from "@/lib/residents";
import { can, isStaff, requiresUnit } from "@/lib/roles";
import { getSession } from "@/lib/session";
import type { Person, Resident, UnitRelation } from "@/types/content";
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

/** Mudanza dentro del condominio, con todo lo vigente (ver `move_belongings()` y `householdLeaving()`). */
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
  const current = person.memberships.find((m) => m.unitId === from)?.relation ?? relation;
  const belongings = await belongingsOf(person, from, current, formData);
  if (!belongings) return missingChoice;
  return done(
    await movePerson(person.id, { fromUnitId: from, toUnitId: to.id, relation, ...belongings }),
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
  const unitId = field(formData, "unitId");
  const membership = person.memberships.find((m) => m.unitId === unitId);
  if (!membership) return notFound;
  const belongings = await belongingsOf(person, unitId, membership.relation, formData);
  if (!belongings) return missingChoice;
  return done(
    await removeMembership(person.id, unitId, belongings),
    `${person.name} ya no está en esta vivienda.${alsoLeft(belongings)}`,
  );
}

/** " También salieron 1 vehículo y 2 mascotas."; vacío si no salió nada. */
function alsoLeft({ vehicleIds, petIds }: { vehicleIds: string[]; petIds: string[] }): string {
  const things = householdText(vehicleIds.length, petIds.length);
  return things && ` También salieron ${things}.`;
}

/** Los vehículos y las mascotas que se van con esa persona, según lo elegido; null si falta elegir. */
async function belongingsOf(person: Person, unitId: string, relation: UnitRelation, formData: FormData) {
  const [units, people, vehicles, pets] = await Promise.all([
    getUnits(),
    getPeople(),
    getVehicles({ unitId }),
    getPets({ unitId }),
  ]);
  const [neighbor] = neighborUnits(
    units.filter((u) => u.id === unitId),
    people,
    vehicles,
  );
  const staying = neighbor.people.filter((p) => p.id !== person.id).map((p) => p.relation);
  return pickBelongings(
    householdLeaving(relation, staying, neighbor.rented),
    { vehicleIds: vehicles.map((v) => v.id), petIds: pets.map((p) => p.id) },
    {
      household: field(formData, "household"),
      vehicleIds: formData.getAll("vehicleId").map(String),
      petIds: formData.getAll("petId").map(String),
    },
  );
}

const missingChoice: ResidentFormState = {
  status: "error",
  message: "Indica qué vehículos y mascotas de la casa se van.",
};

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
  if (!active && membership) {
    const belongings = await belongingsOf(person, unitId, membership.relation, formData);
    if (!belongings) return missingChoice;
    return done(
      await retirePerson(person.id, unitId, belongings),
      `${person.name} quedó dado de baja.${alsoLeft(belongings)}`,
    );
  }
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

/** Marca la vivienda como arrendada (sale lo del dueño, que sigue registrado) o deja de estarlo. */
export async function setUnitRentedAction(_prev: ResidentFormState, formData: FormData): Promise<ResidentFormState> {
  const actor = await manager();
  if (!actor) return forbidden;
  const unit = (await getUnits()).find((u) => u.id === field(formData, "unitId"));
  if (!unit) return { status: "error", message: "La vivienda no existe." };
  const rented = field(formData, "rented") === "true";
  return done(
    await setUnitRented(unit.id, rented),
    rented ? `${unit.label} quedó como arrendada.` : `${unit.label} ya no está arrendada.`,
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
