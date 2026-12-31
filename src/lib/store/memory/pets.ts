import { shortName } from "@/lib/wall";
import type { PetsStore } from "@/lib/store/types";
import type { PetNoticeOutcome } from "@/types/content";
import { MAX_PET_REPORTS_PER_DAY } from "@/lib/pet-reports";
import {
  storedPhoto,
  photoVersion,
  notifyPeople,
  livesElsewhere,
  peopleWithRole,
  residentsOf,
  unitLabelOf,
} from "./helpers";
import { store } from "./state";

const lostCleared = { lostAt: undefined, lostNote: undefined, lostContactName: undefined, lostContactPhone: undefined };

/** Quienes viven en el condominio y no silenciaron las mascotas perdidas. */
const lostPetAudience = () =>
  store.people.filter((p) => p.active && !store.pets.muted.includes(p.id) && !livesElsewhere(p.id)).map((p) => p.id);

/** Como notify_pet_found(): los avisos de "se perdió" dejan de enlazar a la ficha. */
function resolveLostPetNotices(petId: string, resolved: "found" | "inactive") {
  for (const notification of store.notifications) {
    if (notification.kind === "pet-lost" && notification.petId === petId && !notification.resolved) {
      notification.resolved = resolved;
    }
  }
}

const PET_GONE = { ok: false, message: "La mascota no existe o fue dada de baja." } as const;

/** Cierra el aviso abierto a la casa y lo dice en la campana (como los triggers de pet_notices). */
function closeNotice(petId: string, outcome: PetNoticeOutcome) {
  const notice = store.pets.notices.find((item) => item.petId === petId && !item.closedAt);
  if (!notice) return;
  Object.assign(notice, { closedAt: new Date().toISOString(), outcome });
  for (const notification of store.notifications)
    if (notification.kind === "pet-notice" && notification.noticeId === notice.id) notification.resolved = true;
}

/** A los titulares que viven en la casa (como pet_holders()). */
const notifyHolders = (unitId: string, data: Parameters<typeof notifyPeople>[1], actorId?: string) =>
  notifyPeople(
    residentsOf([unitId], true).map((person) => person.id),
    data,
    actorId,
  );

/** Si pasaron menos de esas horas. */
const within = (iso: string, hours: number) => Date.now() - Date.parse(iso) < hours * 3_600_000;

/** Censo de mascotas. */
export const petsStore: PetsStore = {
  async getPets({ unitId }) {
    return store.pets.pets.filter((pet) => pet.active && (unitId === undefined || pet.unitId === unitId));
  },

  async getPet(id) {
    return store.pets.pets.find((pet) => pet.id === id) ?? null;
  },

  async getLostPets() {
    return store.pets.pets
      .filter((pet) => pet.active && pet.lostAt)
      .toSorted((a, b) => (b.lostAt ?? "").localeCompare(a.lostAt ?? ""));
  },

  // * Como mark_managed_pet() y notify_managed_pet(): la que registra la administración pide autorización para la baja.
  async createPet(unitId, input, managedBy) {
    const id = crypto.randomUUID();
    const managed = Boolean(managedBy);
    store.pets.pets.push({
      ...input,
      id,
      unitId,
      managed,
      photos: [],
      active: true,
      createdAt: new Date().toISOString(),
    });
    if (managed)
      notifyHolders(unitId, { kind: "pet-managed", petId: id, name: input.name, registered: true }, managedBy);
    return { ok: true, id };
  },

  async updatePet(id, input) {
    const pet = store.pets.pets.find((p) => p.id === id);
    if (!pet) return { ok: false, message: "La mascota ya no existe." };
    // * Lo opcional que se borró del formulario queda vacío (en la base, null).
    Object.assign(pet, {
      speciesOther: undefined,
      sex: undefined,
      size: undefined,
      color: undefined,
      breed: undefined,
      birthMonth: undefined,
      nationalRegistry: undefined,
      chip: undefined,
      lastVaccineOn: undefined,
      ...input,
    });
    return { ok: true };
  },

  async addPetPhoto(petId, photo) {
    const pet = store.pets.pets.find((p) => p.id === petId);
    if (!pet) return { ok: false, message: "La mascota ya no existe." };
    if (pet.photos.some((p) => p.sortOrder === photo.sortOrder))
      return { ok: false, message: "La foto no llegó bien." };
    const id = crypto.randomUUID();
    store.pets.photos.set(id, { petId, ...storedPhoto(photo) });
    pet.photos = [...pet.photos, { id, width: photo.width, height: photo.height, sortOrder: photo.sortOrder }].toSorted(
      (a, b) => a.sortOrder - b.sortOrder,
    );
    return { ok: true };
  },

  async deletePetPhoto(petId, photoId) {
    const pet = store.pets.pets.find((p) => p.id === petId);
    if (!pet || !pet.photos.some((photo) => photo.id === photoId))
      return { ok: false, message: "La foto ya no existe." };
    pet.photos = pet.photos.filter((photo) => photo.id !== photoId);
    store.pets.photos.delete(photoId);
    return { ok: true };
  },

  async getPetPhoto(photoId, thumb) {
    const photo = store.pets.photos.get(photoId);
    return photo ? photoVersion(photo, thumb) : null;
  },

  // * Como el trigger track_pet_deactivation: dada de baja, deja de estar perdida.
  async setPetActive(id, active) {
    const pet = store.pets.pets.find((p) => p.id === id);
    if (!pet) return { ok: false, message: "La mascota ya no existe." };
    pet.active = active;
    if (!active) closeNotice(pet.id, "inactive");
    if (!active && pet.lostAt) {
      Object.assign(pet, lostCleared);
      resolveLostPetNotices(pet.id, "inactive");
    }
    return { ok: true };
  },

  // * Como report_lost_pet() y notify_pet_lost(): el contacto es quien la reporta si vive ahí; avisa a todos.
  async reportLostPet(id, note, reporter) {
    const pet = store.pets.pets.find((p) => p.id === id);
    if (!pet || !pet.active) return { ok: false, message: "La mascota no existe o fue dada de baja." };
    const wasLost = Boolean(pet.lostAt);
    Object.assign(pet, {
      lostAt: pet.lostAt ?? new Date().toISOString(),
      lostNote: note,
      lostContactName: reporter.livesThere ? shortName(reporter.name) : undefined,
      lostContactPhone: reporter.livesThere ? reporter.phone : undefined,
    });
    if (!wasLost) closeNotice(pet.id, "lost");
    if (!wasLost)
      notifyPeople(
        lostPetAudience(),
        { kind: "pet-lost", petId: pet.id, name: pet.name, species: pet.species, unitLabel: unitLabelOf(pet.unitId) },
        reporter.personId,
      );
    return { ok: true };
  },

  // * Como mark_pet_found() y notify_pet_found(): cierra los avisos de perdida y avisa a todos que apareció.
  async markPetFound(id, finderId) {
    const pet = store.pets.pets.find((p) => p.id === id);
    if (!pet) return { ok: false, message: "La mascota ya no existe." };
    if (!pet.lostAt) return { ok: true };
    Object.assign(pet, lostCleared);
    resolveLostPetNotices(pet.id, "found");
    notifyPeople(
      lostPetAudience(),
      { kind: "pet-found", petId: pet.id, name: pet.name, species: pet.species, unitLabel: unitLabelOf(pet.unitId) },
      finderId,
    );
    return { ok: true };
  },

  async getPetNotices({ petId, open }) {
    return store.pets.notices
      .filter((notice) => (!petId || notice.petId === petId) && (!open || !notice.closedAt))
      .map((notice) => {
        const { senderId, ...item } = notice;
        void senderId;
        return item;
      })
      .toReversed();
  },

  // * Como send_pet_notice(): a todos los de la casa, también a quien silenció las perdidas.
  async sendPetNotice(petId, { reason, note }, senderId) {
    const pet = store.pets.pets.find((p) => p.id === petId);
    if (!pet || !pet.active) return PET_GONE;
    closeNotice(petId, "replaced");
    const id = crypto.randomUUID();
    store.pets.notices.push({ id, petId, reason, note, createdAt: new Date().toISOString(), senderId });
    notifyPeople(
      residentsOf([pet.unitId]).map((person) => person.id),
      { kind: "pet-notice", noticeId: id, petId, name: pet.name, reason, note: note ?? null },
      senderId,
    );
    return { ok: true };
  },

  // * Como answer_pet_notice().
  async answerPetNotice(id, answer, person) {
    const notice = store.pets.notices.find((item) => item.id === id);
    const pet = store.pets.pets.find((p) => p.id === notice?.petId);
    if (!notice || !pet) return { ok: false, message: "El aviso no existe." };
    if (notice.closedAt) return { ok: false, message: "Este aviso ya se cerró." };
    if (answer === "on-way" && notice.onWayName) return { ok: true };
    const by = shortName(person.name);
    if (answer === "on-way") notice.onWayName = by;
    else closeNotice(pet.id, answer);
    notifyPeople(
      [notice.senderId],
      { kind: "pet-notice-reply", petId: pet.id, name: pet.name, answer, by, unitLabel: unitLabelOf(pet.unitId) },
      person.id,
    );
    return { ok: true };
  },

  async closePetNotice(id) {
    const notice = store.pets.notices.find((item) => item.id === id && !item.closedAt);
    if (notice) closeNotice(notice.petId, "closed");
    return { ok: true };
  },

  // * Si la mascota salió del censo por otro camino, la solicitud ya no corre (close_pet_removal_on_change()).
  async getPetRemovals({ petId, open }) {
    const active = new Set(store.pets.pets.filter((pet) => pet.active).map((pet) => pet.id));
    return store.pets.removals
      .filter((item) => (!petId || item.petId === petId) && (!open || (!item.closedAt && active.has(item.petId))))
      .toReversed();
  },

  // * Como request_pet_removal().
  async requestPetRemoval(petId, { reason, note }, person) {
    const pet = store.pets.pets.find((p) => p.id === petId);
    if (!pet || !pet.active) return PET_GONE;
    if (store.pets.removals.some((item) => item.petId === petId && !item.closedAt))
      return { ok: false, message: "Ya hay una solicitud: la administración la está revisando." };
    store.pets.removals.push({
      id: crypto.randomUUID(),
      petId,
      reason,
      note,
      requestedBy: shortName(person.name),
      createdAt: new Date().toISOString(),
    });
    notifyPeople(
      peopleWithRole("admin"),
      { kind: "pet-removal-requested", petId, name: pet.name, reason, unitLabel: unitLabelOf(pet.unitId) },
      person.id,
    );
    return { ok: true };
  },

  // * Como review_pet_removal().
  async reviewPetRemoval(id, approve, reply, actorId) {
    const request = store.pets.removals.find((item) => item.id === id && !item.closedAt);
    const pet = store.pets.pets.find((p) => p.id === request?.petId);
    if (!request || !pet?.active) return { ok: false, message: "Esta solicitud ya se respondió." };
    Object.assign(request, {
      closedAt: new Date().toISOString(),
      outcome: approve ? "approved" : "rejected",
      reply,
    });
    if (approve) await petsStore.setPetActive(pet.id, false);
    notifyHolders(
      pet.unitId,
      { kind: "pet-removal-reviewed", petId: pet.id, name: pet.name, approved: approve, reply: reply ?? null },
      actorId,
    );
    return { ok: true };
  },

  // * Como set_pet_managed().
  async setPetManaged(petId, managed, actorId) {
    const pet = store.pets.pets.find((p) => p.id === petId);
    if (!pet || !pet.active) return PET_GONE;
    if (!managed && store.pets.removals.some((item) => item.petId === petId && !item.closedAt))
      return { ok: false, message: "Responde primero la solicitud de baja." };
    if (managed && !pet.managed)
      notifyHolders(pet.unitId, { kind: "pet-managed", petId, name: pet.name, registered: false }, actorId);
    pet.managed = managed;
    return { ok: true };
  },

  async getPetReports() {
    return store.pets.reports
      .filter((report) => !report.closedAt)
      .map(({ id, kind, species, place, createdAt, photo }) => ({
        id,
        kind,
        species,
        place,
        createdAt,
        hasPhoto: Boolean(photo),
      }))
      .toReversed();
  },

  async getRecentPetReports() {
    return store.pets.reports
      .filter((report) => !report.closedAt && within(report.createdAt, 1))
      .map(({ kind, species }) => ({ kind, species }));
  },

  // * Como report_pet().
  async reportPet(input, photo, reporterId) {
    const today = store.pets.reports.filter(
      (report) => report.reporterId === reporterId && within(report.createdAt, 24),
    ).length;
    if (today >= MAX_PET_REPORTS_PER_DAY)
      return {
        ok: false,
        message: `Ya enviaste ${MAX_PET_REPORTS_PER_DAY} avisos hoy. Si es urgente, llama a la conserjería.`,
      };
    store.pets.reports.push({
      ...input,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      reporterId,
      photo: photo && storedPhoto({ ...photo, sortOrder: 0 }),
    });
    notifyPeople(peopleWithRole("concierge"), {
      kind: "pet-report",
      reportKind: input.kind,
      species: input.species,
      place: input.place,
    });
    return { ok: true };
  },

  // * Como close_pet_report().
  async closePetReport(id, outcome, actorId) {
    const report = store.pets.reports.find((item) => item.id === id && !item.closedAt);
    if (!report) return { ok: false, message: "Este aviso ya se cerró." };
    Object.assign(report, { closedAt: new Date().toISOString(), outcome });
    notifyPeople([report.reporterId], { kind: "pet-report-reviewed", outcome }, actorId);
    return { ok: true };
  },

  async getPetReportPhoto(id, thumb) {
    const photo = store.pets.reports.find((item) => item.id === id)?.photo;
    return photo ? photoVersion(photo, thumb) : null;
  },

  // * Como send_pet_reminder().
  async sendPetReminder(species, actorId) {
    if (store.pets.reminders.some((item) => item.species === species && within(item.sentAt, 24 * 7)))
      return { ok: false, message: "Ya enviaste este recordatorio esta semana." };
    const units = new Set(
      store.pets.pets.filter((pet) => pet.active && pet.species === species).map((pet) => pet.unitId),
    );
    if (!units.size) return { ok: false, message: "No hay casas con esas mascotas en el censo." };
    store.pets.reminders.push({ species, sentAt: new Date().toISOString() });
    notifyPeople(
      residentsOf([...units]).map((person) => person.id),
      { kind: "pet-reminder", species },
      actorId,
    );
    return { ok: true, units: units.size };
  },

  async getPetNotifications(personId) {
    return !store.pets.muted.includes(personId);
  },

  async setPetNotifications(personId, enabled) {
    store.pets.muted = store.pets.muted.filter((id) => id !== personId);
    if (!enabled) store.pets.muted.push(personId);
    return { ok: true };
  },
};
