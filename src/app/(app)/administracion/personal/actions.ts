"use server";

import { refresh, revalidatePath } from "next/cache";
import { createPerson, getPeople, setPersonActive, updatePerson, type ChangeResult } from "@/lib/data";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";
import { parseStaff, staffRoles } from "@/lib/staff";
import type { Person, Resident } from "@/types/content";
import type { ResidentFormState } from "@/components/residents/types";
import { STAFF_HREF } from "./view";

/**
 * * Sección Personal: solo el super administrador (`staff:manage`). Cada acción vuelve a validar la
 * * sesión y las reglas de lib/staff.ts; con Supabase, la base las exige otra vez (guard_people_changes).
 */

const forbidden: ResidentFormState = { status: "error", message: "Solo el super administrador maneja el personal." };
const notFound: ResidentFormState = { status: "error", message: "La cuenta ya no existe. Recarga la página." };

async function manager(): Promise<Resident | null> {
  const { resident } = await getSession();
  return can(resident.role, "staff:manage") ? resident : null;
}

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "");

/** Solo cuentas de personal: el comité y los vecinos se editan en Vecinos. */
async function staffPerson(personId: string): Promise<Person | null> {
  const person = (await getPeople()).find((p) => p.id === personId);
  return person && staffRoles.includes(person.role) ? person : null;
}

function done(result: ChangeResult, message: string): ResidentFormState {
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath(STAFF_HREF);
  refresh();
  return { status: "success", message };
}

/** Agrega una cuenta de personal, sin vivienda (`intent=create`), o edita sus datos y su perfil (`intent=update`). */
export async function saveStaffAction(_prev: ResidentFormState, formData: FormData): Promise<ResidentFormState> {
  const actor = await manager();
  if (!actor) return forbidden;
  const fields = {
    name: field(formData, "name"),
    email: field(formData, "email"),
    phone: field(formData, "phone"),
    rut: field(formData, "rut"),
    foreignDocument: field(formData, "foreignDocument"),
    role: field(formData, "role"),
  };

  if (field(formData, "intent") === "create") {
    const parsed = parseStaff(fields, actor);
    if (!parsed.ok) return { status: "error", message: parsed.message, fieldErrors: parsed.fieldErrors };
    return done(await createPerson(parsed.input), `${parsed.input.name} quedó en el personal.`);
  }

  const person = await staffPerson(field(formData, "personId"));
  if (!person) return notFound;
  const parsed = parseStaff(fields, actor, person);
  if (!parsed.ok) return { status: "error", message: parsed.message, fieldErrors: parsed.fieldErrors };
  return done(await updatePerson(person.id, parsed.input), `Datos de ${parsed.input.name} guardados.`);
}

/** Da de baja (`active=false`) o reactiva una cuenta de personal. Nadie se da de baja a sí mismo. */
export async function setStaffActiveAction(_prev: ResidentFormState, formData: FormData): Promise<ResidentFormState> {
  const actor = await manager();
  if (!actor) return forbidden;
  const person = await staffPerson(field(formData, "personId"));
  if (!person) return notFound;
  const active = field(formData, "active") === "true";
  if (!active && person.id === actor.id) return { status: "error", message: "No puedes darte de baja a ti mismo." };
  return done(
    await setPersonActive(person.id, active),
    active ? `${person.name} está activo de nuevo.` : `${person.name} quedó dado de baja.`,
  );
}
