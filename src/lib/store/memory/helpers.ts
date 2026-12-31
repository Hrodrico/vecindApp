import type { NotificationData, Person, ResidentRole } from "@/types/content";
import { isUnitHolder, livingPeople, mutedMessage } from "@/lib/residents";
import type { NewPhoto } from "@/lib/store/types";
import type { StoredPhoto } from "./state-types";
import { demo } from "./demo-data";
import { store } from "./state";

export const storedPhoto = (photo: NewPhoto): StoredPhoto => ({
  bytes: photo.bytes,
  type: photo.type,
  thumb: photo.thumb && { bytes: photo.thumb.bytes, type: photo.thumb.type },
});

/** Sin miniatura (fotos antiguas), la principal. */
export const photoVersion = (photo: StoredPhoto, thumb = false) =>
  thumb && photo.thumb ? photo.thumb : { bytes: photo.bytes, type: photo.type };

export function findPerson(personId: string): Person {
  const person = store.people.find((p) => p.id === personId);
  if (!person) throw new Error("La persona no existe.");
  return person;
}

/**
 * * Quién hace el cambio en el modo demo: la persona del panel "Demo" de esta petición. Los triggers de la
 * * base lo leen de la sesión; aquí, de getSession() (import diferido: session.ts usa este almacenamiento).
 * * Fuera de una petición (tests unitarios) no hay nadie: se comporta como el sistema.
 */
export async function demoActor(): Promise<Person | null> {
  try {
    const { getSession } = await import("@/lib/session");
    const { resident } = await getSession();
    return store.people.find((person) => person.id === resident.id) ?? null;
  } catch {
    return null;
  }
}

/**
 * Como notify_people(): a cada persona una vez, nunca a quien hizo el cambio (`actorId`). Sin él, como
 * notify_audience(): lo que llega a todos también le llega a quien lo publica.
 */
export function notifyPeople(personIds: readonly (string | undefined)[], data: NotificationData, actorId?: string) {
  const createdAt = new Date().toISOString();
  for (const personId of new Set(personIds)) {
    if (!personId || personId === actorId) continue;
    store.notifications.push({ ...data, id: crypto.randomUUID(), personId, createdAt, readAt: null });
  }
}

/** Como lives_in_unit(): personas activas que viven en alguna de esas casas (el dueño de una arrendada, no). */
export const residentsOf = (unitIds: readonly string[], holdersOnly = false): Person[] =>
  livingPeople(store.people, store.units).filter(
    (person) =>
      person.active &&
      person.memberships.some((m) => unitIds.includes(m.unitId) && (!holdersOnly || isUnitHolder(m.relation))),
  );

/** Como lives_elsewhere(): vecino que solo es dueño de casas arrendadas. */
export const livesElsewhere = (personId: string): boolean => {
  const person = store.people.find((p) => p.id === personId);
  if (!person?.memberships.length || (person.role !== "resident" && !store.blocked.includes(personId))) return false;
  return livingPeople([person], store.units)[0].memberships.length === 0;
};

/** Como los triggers reject_blocked_author() y reject_absent_owner(). */
export const mutedReason = (personId: string): string | undefined =>
  mutedMessage({ role: "resident", blocked: store.blocked.includes(personId), absentOwner: livesElsewhere(personId) });

export const peopleWithRole = (role: ResidentRole) =>
  store.people.filter((person) => person.role === role && person.active).map((person) => person.id);

export const unitLabelOf = (unitId: string | undefined) => demo.units.find((unit) => unit.id === unitId)?.label ?? null;
