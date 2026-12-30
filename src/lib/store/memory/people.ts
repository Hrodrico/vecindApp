import { canBeBlocked, livesInUnit, livingPeople } from "@/lib/residents";
import type { Person, PersonInput, UnitRelation } from "@/types/content";
import { frequentCount, isActiveFrequent } from "@/lib/frequent-visitors";
import { shortName } from "@/lib/wall";
import { duplicateMessages, type Belongings, type ChangeResult, type PeopleStore } from "@/lib/store/types";
import { demo } from "./demo-data";
import { removeFrequentVisitorsOf, cancelVisitorPassesOf, frequentLimitReached } from "./visitors";
import { cancelUpcomingReservationsOf, closeWorkPermitsOf } from "./parking";
import { store } from "./state";
import { findPerson, demoActor, notifyPeople, peopleWithRole, residentsOf, unitLabelOf } from "./helpers";
import { dropCommitteeNotice } from "./directory";
import { petsStore } from "./pets";

const isRented = (unitId: string) =>
  store.units.some((u) => u.id === unitId && u.rented) ||
  store.people.some((p) => p.active && p.memberships.some((m) => m.unitId === unitId && m.relation === "tenant"));

/** Como clear_owner_household() y la marca: sale lo del dueño, salvo que ya estuviera arrendada. */
async function rentUnit(unitId: string) {
  const unit = store.units.find((u) => u.id === unitId);
  if (!unit) return;
  if (!isRented(unitId)) {
    store.vehicles = store.vehicles.filter((v) => v.unitId !== unitId);
    for (const pet of store.pets.pets.filter((p) => p.active && p.unitId === unitId))
      await petsStore.setPetActive(pet.id, false);
    for (const person of store.people.filter((p) => p.memberships.some((m) => m.unitId === unitId))) {
      removeFrequentVisitorsOf(person.id, unitId);
      cancelVisitorPassesOf(person.id, unitId);
      closeWorkPermitsOf(person.id, unitId);
    }
    cancelUpcomingReservationsOf(unitId);
    store.parcels.expected = store.parcels.expected.filter((item) => item.unitId !== unitId);
  }
  unit.rented = true;
}

/** Como el trigger unit_members_tenant_arrived: la casa que deja un arrendatario sigue arrendada. */
function keepRented(personId: string, unitId?: string) {
  for (const m of findPerson(personId).memberships)
    if (m.relation === "tenant" && (unitId === undefined || m.unitId === unitId)) {
      const unit = store.units.find((u) => u.id === m.unitId);
      if (unit) unit.rented = true;
    }
}

async function removeBelongings(unitId: string, { vehicleIds, petIds }: Belongings) {
  store.vehicles = store.vehicles.filter((v) => v.unitId !== unitId || !vehicleIds.includes(v.id));
  for (const pet of store.pets.pets.filter((p) => p.active && p.unitId === unitId && petIds.includes(p.id)))
    await petsStore.setPetActive(pet.id, false);
}

/** Como clear_empty_unit(): se fue la última persona que vivía ahí y se cancela lo vigente. */
function clearEmptyUnit(unitId: string) {
  if (livingPeople(store.people, store.units).some((p) => p.active && p.memberships.some((m) => m.unitId === unitId)))
    return;
  cancelUpcomingReservationsOf(unitId);
  for (const visitor of store.frequentVisitors)
    if (visitor.unitId === unitId && isActiveFrequent(visitor)) visitor.status = "removed";
  store.parcels.expected = store.parcels.expected.filter((item) => item.unitId !== unitId);
}

/** Como household_since(): ahora si la casa está vacía o, si ya vive su familia, la fecha de ella. */
function householdSince(unitId: string, personId: string, relation: UnitRelation): string | undefined {
  const living = livingPeople(store.people, store.units)
    .filter((p) => p.active && p.id !== personId)
    .flatMap((p) => p.memberships.filter((m) => m.unitId === unitId))
    .filter((m) => relation !== "tenant" || m.relation === "tenant");
  const holders = living.filter((m) => m.relation !== "other");
  const family = holders.length ? holders : living;
  if (!family.length) return new Date().toISOString();
  return family.some((m) => !m.livingSince) ? undefined : family.map((m) => m.livingSince).toSorted()[0];
}

/** Mismos mensajes que la base para un dato repetido (únicos por condominio). */
function duplicateOf(input: PersonInput, exceptId?: string): ChangeResult | null {
  const others = store.people.filter((person) => person.id !== exceptId);
  if (input.email && others.some((person) => person.email === input.email))
    return { ok: false, message: duplicateMessages.email };
  if (input.rut && others.some((person) => person.rut === input.rut))
    return { ok: false, message: duplicateMessages.rut };
  if (input.foreignId && others.some((person) => person.foreignId === input.foreignId))
    return { ok: false, message: duplicateMessages.foreign_id };
  return null;
}

/** Como notify_contact_change(): a la administración (salvo ella misma) y a conserjería si está encendido. */
function notifyContactChange(
  actor: Person,
  unitId: string | undefined,
  change: "phone" | "plate-added" | "plate-removed",
  value: string,
) {
  const recipients = [
    ...(actor.role === "admin" || actor.role === "superadmin" ? [] : peopleWithRole("admin")),
    ...(actor.role !== "concierge" && store.enabledToggles.includes("contactChangeConcierge")
      ? peopleWithRole("concierge")
      : []),
  ];
  const unitLabel = unitId
    ? unitLabelOf(unitId)
    : actor.memberships
        .map((m) => unitLabelOf(m.unitId))
        .filter(Boolean)
        .join(", ") || null;
  notifyPeople(recipients, { kind: "contact-change", personName: actor.name, unitLabel, change, value }, actor.id);
}

/** Viviendas, personas, sus vínculos y sus patentes. */
export const peopleStore: PeopleStore = {
  async getUnits() {
    return store.units;
  },

  async getUnit(id) {
    return store.units.find((unit) => unit.id === id);
  },

  async setUnitExterior(unitId, exterior) {
    const unit = store.units.find((u) => u.id === unitId);
    if (!unit) return { ok: false, message: "La vivienda no existe." };
    unit.exterior = exterior;
    return { ok: true };
  },

  async setUnitRented(unitId, rented) {
    if (rented) {
      if (isRented(unitId)) return { ok: true };
      await rentUnit(unitId);
      // * Como en la base: la familia del dueño también se va.
      for (const person of store.people.filter((p) =>
        p.memberships.some((m) => m.unitId === unitId && m.relation === "other"),
      )) {
        if (person.memberships.length > 1)
          await this.removeMembership(person.id, unitId, { vehicleIds: [], petIds: [] });
        else if (person.id !== (await demoActor())?.id) await this.setPersonActive(person.id, false);
      }
    } else {
      const tenant = (m: { unitId: string; relation: string }) => m.unitId === unitId && m.relation === "tenant";
      if (store.people.some((p) => p.active && p.memberships.some(tenant)))
        return { ok: false, message: "En la casa vive un arrendatario." };
      const unit = store.units.find((u) => u.id === unitId);
      if (unit) unit.rented = false;
    }
    return { ok: true };
  },

  async getResidents() {
    return demo.residents;
  },

  async getPeople() {
    return structuredClone(store.people);
  },

  async getVehicles(options) {
    return store.vehicles.filter((vehicle) => !options?.unitId || vehicle.unitId === options.unitId);
  },

  async getUnitShortNames() {
    return store.people
      .filter((person) => person.active)
      .toSorted((a, b) => a.name.localeCompare(b.name, "es"))
      .flatMap((person) => person.memberships.map((m) => ({ unitId: m.unitId, name: shortName(person.name) })));
  },

  async getLastSignIns() {
    return { ...store.signIns };
  },

  async createPerson(input, membership) {
    const duplicate = duplicateOf(input);
    if (duplicate) return duplicate;
    const id = crypto.randomUUID();
    const livingSince = membership && householdSince(membership.unitId, id, membership.relation);
    if (membership?.relation === "tenant") await rentUnit(membership.unitId);
    store.people.push({ ...input, id, active: true, memberships: membership ? [{ ...membership, livingSince }] : [] });
    return { ok: true, id };
  },

  async updatePerson(personId, input) {
    const duplicate = duplicateOf(input, personId);
    if (duplicate) return duplicate;
    // * Los campos opcionales que no vienen se borran (ej: pasó de RUT a pasaporte), como en la base.
    Object.assign(findPerson(personId), {
      email: undefined,
      phone: undefined,
      rut: undefined,
      foreignId: undefined,
      ...input,
    });
    // * Quien deja el comité deja de ser responsable y pierde su cargo y su forma (clear_committee_responsible() en la base).
    if (input.role !== "committee") {
      findPerson(personId).committeeResponsible = false;
      findPerson(personId).committeePosition = undefined;
      findPerson(personId).committeeForm = undefined;
      dropCommitteeNotice(personId);
    }
    return { ok: true };
  },

  async getOwnPhone(personId) {
    return store.people.find((person) => person.id === personId)?.phone;
  },

  async updateOwnPhone(personId, phone) {
    const person = store.people.find((p) => p.id === personId && p.active);
    if (!person) return { ok: false, message: "No se encontró tu cuenta." };
    const changed = person.phone !== phone;
    person.phone = phone;
    if (changed) notifyContactChange(person, undefined, "phone", phone);
    return { ok: true };
  },

  async getOwnDirectorySettings(personId) {
    const person = store.people.find((p) => p.id === personId);
    return {
      showPhone: Boolean(person?.directoryPhone),
      position: person?.committeePosition,
      form: person?.committeeForm,
    };
  },

  async setOwnCommitteeForm(personId, form) {
    const person = store.people.find((p) => p.id === personId && p.active && p.role === "committee");
    if (!person) return { ok: false, message: "Solo los integrantes del comité salen en el directorio." };
    person.committeeForm = form ?? undefined;
    return { ok: true };
  },

  async setOwnDirectoryPhone(personId, visible) {
    const person = store.people.find((p) => p.id === personId && p.active);
    if (!person) return { ok: false, message: "No se encontró tu cuenta." };
    person.directoryPhone = visible;
    return { ok: true };
  },

  async setPersonActive(personId, active) {
    const person = findPerson(personId);
    if (person.active && !active) {
      keepRented(personId);
      removeFrequentVisitorsOf(personId);
      cancelVisitorPassesOf(personId);
      closeWorkPermitsOf(personId);
    }
    const left = person.active && !active;
    person.active = active;
    if (left) for (const m of person.memberships) clearEmptyUnit(m.unitId);
    return { ok: true };
  },

  async getBlockedPeople() {
    return [...store.blocked];
  },

  async isBlocked(personId) {
    return store.blocked.includes(personId);
  },

  async setPersonBlocked(personId, blocked) {
    const person = findPerson(personId);
    // * Como guard_blocked_people() en la base: solo vecinos; al personal se le da de baja en Equipo.
    if (!canBeBlocked(person.role))
      return { ok: false, message: "Solo se bloquea a vecinos; al personal se le da de baja en Equipo." };
    store.blocked = blocked
      ? [...new Set([...store.blocked, personId])]
      : store.blocked.filter((id) => id !== personId);
    return { ok: true };
  },

  async setMembership(personId, membership) {
    const person = findPerson(personId);
    const current = person.memberships.find((m) => m.unitId === membership.unitId);
    // * Corregir la relación no cambia desde cuándo vive ahí.
    const livingSince = current
      ? current.livingSince
      : householdSince(membership.unitId, personId, membership.relation);
    if (membership.relation === "tenant" && !current) await rentUnit(membership.unitId);
    person.memberships = [
      ...person.memberships.filter((m) => m.unitId !== membership.unitId),
      { ...membership, livingSince },
    ];
    return { ok: true };
  },

  // * Como leave_unit().
  async removeMembership(personId, unitId, belongings) {
    const person = findPerson(personId);
    await removeBelongings(unitId, belongings);
    keepRented(personId, unitId);
    person.memberships = person.memberships.filter((m) => m.unitId !== unitId);
    removeFrequentVisitorsOf(personId, unitId);
    cancelVisitorPassesOf(personId, unitId);
    closeWorkPermitsOf(personId, unitId);
    if (person.active) clearEmptyUnit(unitId);
    return { ok: true };
  },

  // * Como retire_person().
  async retirePerson(personId, unitId, belongings) {
    if (!findPerson(personId).memberships.some((m) => m.unitId === unitId))
      return { ok: false, message: "La persona no está en esa vivienda." };
    await removeBelongings(unitId, belongings);
    return this.setPersonActive(personId, false);
  },

  async movePerson(personId, move) {
    const person = findPerson(personId);
    if (person.memberships.some((m) => m.unitId === move.toUnitId))
      return { ok: false, message: duplicateMessages.membership };
    // * Como move_belongings(): lo suyo va con la persona y lo de la casa, con el titular que se muda.
    const { fromUnitId: from, toUnitId: to } = move;
    const relation = person.memberships.find((m) => m.unitId === from)?.relation;
    if (!relation) return { ok: false, message: "La persona no está en esa vivienda." };
    const staying = store.people.filter(
      (p) => p.id !== personId && p.active && p.memberships.some((m) => m.unitId === from),
    );
    const rented = isRented(from);
    const holder = (r: UnitRelation) => r !== "other" && livesInUnit(r, rented);
    // * Con el último titular va lo que no es de nadie en particular.
    const household =
      holder(relation) && !staying.some((p) => p.memberships.some((m) => m.unitId === from && holder(m.relation)));
    const goes = (ownerId: string | undefined) =>
      ownerId === personId || (household && !staying.some((p) => p.id === ownerId));

    const document = (v: { rut?: string; foreignId?: string }) => v.rut ?? v.foreignId;
    const already = store.frequentVisitors.filter((v) => v.unitId === to && isActiveFrequent(v)).map(document);
    const frequent = store.frequentVisitors.filter(
      (v) => v.unitId === from && isActiveFrequent(v) && goes(v.requestedBy) && !already.includes(document(v)),
    );
    if (frequent.length && frequentCount(store.frequentVisitors, to) + frequent.length > store.frequentVisitorLimit)
      return frequentLimitReached();
    const now = new Date();
    const reservations = store.reservations.filter(
      (r) => r.unitId === from && new Date(r.startsAt) > now && !r.cancelledAt && !r.permitId && goes(r.residentId),
    );
    const pending = store.visitorPasses.filter((pass) => !pass.usedAt && !pass.cancelledAt);
    const passes = pending.filter(
      (pass) =>
        pass.unitId === from &&
        pass.authorizedBy === personId &&
        !pending.some((o) => o.unitId === to && o.visitOn === pass.visitOn && document(o) === document(pass)),
    );
    const parcels = store.parcels.parcels.filter(
      (p) => p.unitId === from && p.status === "pending" && (p.recipientId === personId || (household && p.forHolders)),
    );
    const expected = store.parcels.expected.filter((p) => p.unitId === from && p.personId === personId);
    const ofHouse = [
      ...store.vehicles.filter((v) => v.unitId === from && move.vehicleIds.includes(v.id)),
      ...store.pets.pets.filter((pet) => pet.active && pet.unitId === from && move.petIds.includes(pet.id)),
    ];
    keepRented(personId, from);
    const livingSince = householdSince(to, personId, move.relation ?? relation);
    if ((move.relation ?? relation) === "tenant") await rentUnit(to);
    for (const item of [...frequent, ...reservations, ...passes, ...parcels, ...expected, ...ofHouse]) item.unitId = to;
    for (const parcel of parcels) parcel.movedAt = new Date().toISOString();

    removeFrequentVisitorsOf(personId, from);
    cancelVisitorPassesOf(personId, from);
    closeWorkPermitsOf(personId, from);
    person.memberships = person.memberships.map((m) =>
      m.unitId === from ? { unitId: to, relation: move.relation ?? m.relation, livingSince } : m,
    );
    if (person.active) clearEmptyUnit(from);
    return { ok: true };
  },

  async addVehicle(unitId, plate) {
    if (store.vehicles.some((vehicle) => vehicle.plate === plate))
      return { ok: false, message: duplicateMessages.plate };
    store.vehicles.push({ id: crypto.randomUUID(), unitId, plate });
    // * Como notify_own_vehicle(): solo si quien la agrega vive ahí (Mi Perfil).
    const actor = await demoActor();
    if (actor?.memberships.some((m) => m.unitId === unitId)) notifyContactChange(actor, unitId, "plate-added", plate);
    return { ok: true };
  },

  async getHousehold(unitId) {
    return residentsOf([unitId])
      .map(({ id, name, rut, foreignId }) => ({ id, name, rut, foreignId }))
      .toSorted((a, b) => a.name.localeCompare(b.name));
  },

  async getAdministrationEmails() {
    return store.people
      .filter((person) => person.role === "admin" && person.active && person.email)
      .map((person) => person.email as string);
  },

  async getContactChangeConciergeEmails() {
    return [
      ...new Set(
        store.people
          .filter((person) => person.role === "concierge" && person.active && person.email)
          .map((person) => person.email as string),
      ),
    ];
  },

  async deleteVehicle(vehicleId) {
    const vehicle = store.vehicles.find((v) => v.id === vehicleId);
    store.vehicles = store.vehicles.filter((v) => v.id !== vehicleId);
    const actor = await demoActor();
    if (vehicle && actor?.memberships.some((m) => m.unitId === vehicle.unitId))
      notifyContactChange(actor, vehicle.unitId, "plate-removed", vehicle.plate);
    return { ok: true };
  },

  // * En el modo demo nadie inicia sesión: el perfil se elige con el panel Demo (ver lib/session.ts).
  async getCurrentMember() {
    return null;
  },
};
