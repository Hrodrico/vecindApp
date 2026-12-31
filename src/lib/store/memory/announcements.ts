import type { AnnouncementTemplate, Announcement, AnnouncementPhoto, Person } from "@/types/content";
import { canViewAnnouncement } from "@/lib/announcements";
import { duplicateMessages, type ChangeResult, type AnnouncementsStore } from "@/lib/store/types";
import type { StoredNotification, StoredAnnouncement } from "./state-types";
import { livingPeople } from "@/lib/residents";
import { storedPhoto, photoVersion, notifyPeople, residentsOf, unitLabelOf } from "./helpers";
import { config } from "./demo-data";
import { store } from "./state";
import { conciergesStore } from "./concierges";

/** Las notificaciones de un aviso, para corregirlas, cerrarlas o borrarlas con él. */
const isNoticeOf = (announcementId: string) => (notification: StoredNotification) =>
  (notification.kind === "announcement" || notification.kind === "announcement-alert") &&
  notification.announcementId === announcementId;

const findAnnouncement = (id: string) => store.announcements.items.find((item) => item.id === id);

const announcementGone: ChangeResult = { ok: false, message: "El aviso ya no existe." };

function withRead({ publishedAt, ...item }: StoredAnnouncement, personId: string): Announcement {
  return {
    ...item,
    publishedAt: publishedAt ?? "",
    read: store.announcements.reads.some((read) => read.announcementId === item.id && read.personId === personId),
  };
}

/** Avisos y avisos rápidos. */
export const announcementsStore: AnnouncementsStore = {
  async getAnnouncements(viewer) {
    return store.announcements.items
      .filter((item) => item.publishedAt && canViewAnnouncement(item, viewer))
      .toSorted((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))
      .map((item) => withRead(item, viewer.personId));
  },

  async getAnnouncement(id, viewer) {
    const item = findAnnouncement(id);
    return item?.publishedAt && canViewAnnouncement(item, viewer) ? withRead(item, viewer.personId) : null;
  },

  async getAnnouncementAuthorId(id) {
    return findAnnouncement(id)?.authorId ?? null;
  },

  async createAnnouncement(input, author) {
    const id = crypto.randomUUID();
    const shift = author.role === "concierge" ? await conciergesStore.getConciergeShift() : null;
    store.announcements.items.push({
      ...input,
      id,
      authorRole: author.role,
      authorId: author.id,
      conciergeId: shift?.conciergeId,
      photos: [],
    });
    return { ok: true, id };
  },

  async addAnnouncementPhoto(id, photo) {
    const item = findAnnouncement(id);
    if (!item) return announcementGone;
    const photoId = crypto.randomUUID();
    const added: AnnouncementPhoto = {
      id: photoId,
      width: photo.width,
      height: photo.height,
      sortOrder: photo.sortOrder,
    };
    store.announcements.photos.set(photoId, { announcementId: id, ...storedPhoto(photo) });
    item.photos = [...item.photos, added].toSorted((a, b) => a.sortOrder - b.sortOrder);
    return { ok: true };
  },

  async setAnnouncementDocument(id, { name, bytes }) {
    const item = findAnnouncement(id);
    if (!item) return announcementGone;
    store.announcements.documents.set(id, bytes);
    item.document = { name, bytes: bytes.length };
    return { ok: true };
  },

  async publishAnnouncement(id) {
    const item = findAnnouncement(id);
    if (!item) return announcementGone;
    if (item.publishedAt) return { ok: true };
    item.publishedAt = new Date().toISOString();
    const homes = residentsOf(item.unitIds).map((person) => person.id);
    // * Como publish_announcement(): a todos o, si es para casas elegidas, a ellas, a la administración y a quien publica.
    notifyPeople(
      store.people
        .filter(
          (person) =>
            person.active &&
            (item.unitIds.length === 0 ||
              person.role === "admin" ||
              person.id === item.authorId ||
              homes.includes(person.id)),
        )
        .map((person) => person.id),
      {
        kind: item.push ? "announcement-alert" : "announcement",
        announcementId: id,
        title: item.title,
        type: item.kind,
      },
    );
    return { ok: true };
  },

  async updateAnnouncement(id, input) {
    const item = findAnnouncement(id);
    if (!item) return announcementGone;
    Object.assign(item, {
      eventOn: undefined,
      fromTime: undefined,
      toTime: undefined,
      ...input,
      editedAt: new Date().toISOString(),
    });
    for (const notice of store.notifications.filter(isNoticeOf(id))) Object.assign(notice, { title: input.title });
    return { ok: true };
  },

  async resolveAnnouncement(id, resolved) {
    const item = findAnnouncement(id);
    if (!item) return announcementGone;
    item.resolvedAt = resolved ? (item.resolvedAt ?? new Date().toISOString()) : undefined;
    for (const notice of store.notifications.filter(isNoticeOf(id)))
      Object.assign(notice, { resolved: resolved || undefined });
    return { ok: true };
  },

  async deleteAnnouncement(id) {
    if (!findAnnouncement(id)) return announcementGone;
    const { items, photos, documents, reads } = store.announcements;
    store.announcements.items = items.filter((item) => item.id !== id);
    store.announcements.reads = reads.filter((read) => read.announcementId !== id);
    for (const [photoId, photo] of photos) if (photo.announcementId === id) photos.delete(photoId);
    documents.delete(id);
    const ofThis = isNoticeOf(id);
    store.notifications = store.notifications.filter((notification) => !ofThis(notification));
    return { ok: true };
  },

  async getAnnouncementPhoto(photoId, thumb) {
    const photo = store.announcements.photos.get(photoId);
    return photo ? photoVersion(photo, thumb) : null;
  },

  async getAnnouncementDocument(id) {
    const bytes = store.announcements.documents.get(id);
    const name = findAnnouncement(id)?.document?.name;
    return bytes && name ? { bytes, name } : null;
  },

  async markAnnouncementRead(id, personId) {
    if (!findAnnouncement(id)?.publishedAt) return;
    const readAt = new Date().toISOString();
    const { reads } = store.announcements;
    if (!reads.some((read) => read.announcementId === id && read.personId === personId))
      reads.push({ announcementId: id, personId, readAt });
    const ofThis = isNoticeOf(id);
    for (const notification of store.notifications)
      if (ofThis(notification) && notification.personId === personId) notification.readAt ??= readAt;
  },

  async getAnnouncementReadCounts(ids) {
    const counts: Record<string, { read: number; total: number }> = {};
    for (const id of ids) {
      const item = findAnnouncement(id);
      if (!item) continue;
      const homes = (people: Person[]) =>
        new Set(
          people
            .flatMap((person) => person.memberships.map((membership) => membership.unitId))
            .filter((unitId) => item.unitIds.length === 0 || item.unitIds.includes(unitId)),
        ).size;
      const active = livingPeople(store.people, store.units).filter((person) => person.active);
      const readers = store.announcements.reads.filter((read) => read.announcementId === id);
      counts[id] = {
        read: homes(active.filter((person) => readers.some((read) => read.personId === person.id))),
        total: homes(active),
      };
    }
    return counts;
  },

  async getAnnouncementTemplates() {
    return store.announcements.templates.toSorted((a, b) => a.title.localeCompare(b.title, config.locale));
  },

  async saveAnnouncementTemplate(input, id) {
    const { templates } = store.announcements;
    const sameTitle = (template: AnnouncementTemplate) =>
      template.id !== id &&
      template.title.toLocaleLowerCase(config.locale) === input.title.toLocaleLowerCase(config.locale);
    if (templates.some(sameTitle)) return { ok: false, message: duplicateMessages.announcementTemplate };
    if (!id) {
      templates.push({ ...input, id: crypto.randomUUID() });
      return { ok: true };
    }
    const template = templates.find((t) => t.id === id);
    if (!template) return { ok: false, message: "El aviso rápido ya no existe." };
    Object.assign(template, input);
    return { ok: true };
  },

  async deleteAnnouncementTemplate(id) {
    const { templates } = store.announcements;
    if (!templates.some((t) => t.id === id)) return { ok: false, message: "El aviso rápido ya no existe." };
    store.announcements.templates = templates.filter((t) => t.id !== id);
    return { ok: true };
  },

  async getAnnouncementReaders(id) {
    return store.announcements.reads
      .filter((read) => read.announcementId === id)
      .toSorted((a, b) => b.readAt.localeCompare(a.readAt))
      .flatMap((read) => {
        const person = store.people.find((p) => p.id === read.personId);
        if (!person) return [];
        const homes = person.memberships.map((membership) => unitLabelOf(membership.unitId)).filter(Boolean);
        return [{ name: person.name, unitLabel: homes.join(", ") || null, readAt: read.readAt }];
      });
  },
};
