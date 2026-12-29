import type { LogbookEntry } from "@/types/content";
import { duplicateMessages, type LogbookStore } from "@/lib/store/types";
import { storedPhoto, photoVersion, notifyPeople, peopleWithRole, unitLabelOf } from "./helpers";
import { config } from "./demo-data";
import { store } from "./state";
import { conciergesStore } from "./concierges";

/** Como logbook_readers(): la administración y los responsables del comité habilitados (sin bloquear). */
const logbookReaders = () => [
  ...peopleWithRole("admin"),
  ...(store.enabledToggles.includes("committeeLogbook")
    ? store.people
        .filter((p) => p.role === "committee" && p.active && p.committeeResponsible && !store.blocked.includes(p.id))
        .map((p) => p.id)
    : []),
];

const findLogbookEntry = (id: string) => store.logbook.entries.find((entry) => entry.id === id);

const logbookGone = { ok: false, message: "El registro ya no existe." } as const;

const byNewest = (a: LogbookEntry, b: LogbookEntry) => b.occurredAt.localeCompare(a.occurredAt);

/** Libro de novedades. */
export const logbookStore: LogbookStore = {
  async getLogbookEntries({ from, to }) {
    return store.logbook.entries
      .filter((entry) => entry.occurredAt >= from && entry.occurredAt < to)
      .toSorted(byNewest)
      .map((entry) => structuredClone(entry));
  },

  async getOpenLogbookComplaints() {
    return store.logbook.entries
      .filter((entry) => entry.status === "open")
      .toSorted((a, b) => a.occurredAt.localeCompare(b.occurredAt))
      .map((entry) => structuredClone(entry));
  },

  async getLogbookEntry(id) {
    const entry = findLogbookEntry(id);
    return entry ? structuredClone(entry) : null;
  },

  async addLogbookEntry(input, author) {
    const id = crypto.randomUUID();
    const shift = await conciergesStore.getConciergeShift();
    const complaint = input.kind === "complaint";
    store.logbook.entries.push({
      ...input,
      id,
      unitId: complaint ? input.unitId : null,
      status: complaint ? "open" : null,
      response: null,
      respondedAt: null,
      responderRole: null,
      authorId: author.id,
      authorRole: author.role,
      conciergeId: shift?.conciergeId ?? null,
      createdAt: new Date().toISOString(),
      editedAt: null,
      versions: [],
      photos: [],
    });
    // * Como add_logbook_entry(): un reclamo avisa a quienes lo responden.
    if (complaint)
      notifyPeople(
        logbookReaders(),
        {
          kind: "logbook-complaint",
          entryId: id,
          activity: input.activity,
          unitLabel: unitLabelOf(input.unitId ?? undefined),
        },
        author.id,
      );
    return { ok: true, id };
  },

  async addLogbookPhoto(id, photo) {
    const entry = findLogbookEntry(id);
    if (!entry) return logbookGone;
    if (entry.photos.some((item) => item.sortOrder === photo.sortOrder))
      return { ok: false, message: "La foto no llegó bien. Inténtalo de nuevo." };
    const photoId = crypto.randomUUID();
    store.logbook.photos.set(photoId, { entryId: id, ...storedPhoto(photo) });
    entry.photos = [
      ...entry.photos,
      { id: photoId, width: photo.width, height: photo.height, sortOrder: photo.sortOrder },
    ].toSorted((a, b) => a.sortOrder - b.sortOrder);
    return { ok: true };
  },

  async correctLogbookEntry(id, input) {
    const entry = findLogbookEntry(id);
    if (!entry) return logbookGone;
    const unitId = entry.kind === "complaint" ? input.unitId : null;
    if (entry.activity === input.activity && entry.notes === input.notes && entry.unitId === unitId)
      return { ok: true };
    entry.versions.push({
      activity: entry.activity,
      notes: entry.notes,
      unitId: entry.unitId,
      replacedAt: new Date().toISOString(),
    });
    Object.assign(entry, { activity: input.activity, notes: input.notes, unitId, editedAt: new Date().toISOString() });
    return { ok: true };
  },

  async answerLogbookComplaint(id, { response, close }, responder) {
    const entry = findLogbookEntry(id);
    if (!entry || entry.kind !== "complaint") return { ok: false, message: "El reclamo ya no existe." };
    if (response) {
      Object.assign(entry, { response, respondedAt: new Date().toISOString(), responderRole: responder.role });
    }
    entry.status = close ? "closed" : "open";
    // * Como answer_logbook_complaint(): cerrado, el aviso de la campana ya no espera nada.
    if (close)
      store.notifications = store.notifications.filter(
        (notification) => !(notification.kind === "logbook-complaint" && notification.entryId === id),
      );
    return { ok: true };
  },

  async getLogbookPhoto(photoId, thumb) {
    const photo = store.logbook.photos.get(photoId);
    return photo ? photoVersion(photo, thumb) : null;
  },

  async getLogbookPhrases() {
    return store.logbook.phrases.toSorted((a, b) => a.text.localeCompare(b.text, config.locale));
  },

  async saveLogbookPhrase({ text, notes }, id) {
    const { phrases } = store.logbook;
    const lower = text.toLocaleLowerCase(config.locale);
    if (phrases.some((phrase) => phrase.id !== id && phrase.text.toLocaleLowerCase(config.locale) === lower))
      return { ok: false, message: duplicateMessages.logbookPhrase };
    if (!id) {
      phrases.push({ id: crypto.randomUUID(), text, notes });
      return { ok: true };
    }
    const phrase = phrases.find((item) => item.id === id);
    if (!phrase) return { ok: false, message: "La frase rápida ya no existe." };
    phrase.text = text;
    phrase.notes = notes;
    return { ok: true };
  },

  async deleteLogbookPhrase(id) {
    const { phrases } = store.logbook;
    if (!phrases.some((phrase) => phrase.id === id)) return { ok: false, message: "La frase rápida ya no existe." };
    store.logbook.phrases = phrases.filter((phrase) => phrase.id !== id);
    return { ok: true };
  },
};
