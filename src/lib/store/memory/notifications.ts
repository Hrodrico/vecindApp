import type { AppNotification } from "@/types/content";
import type { NotificationsStore } from "@/lib/store/types";
import type { StoredNotification } from "./state-types";
import { store } from "./state";

/** Lo que se entrega de una notificación: sin la persona, como la base (cada uno lee solo las suyas). */
function publicNotification(stored: StoredNotification): AppNotification {
  const copy: Partial<StoredNotification> = structuredClone(stored);
  delete copy.personId;
  return copy as AppNotification;
}

/** La campana y los avisos al celular. */
export const notificationsStore: NotificationsStore = {
  async getNotifications(personId) {
    return store.notifications
      .filter((n) => n.personId === personId)
      .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(publicNotification);
  },

  async markNotificationRead(id, personId) {
    const notification = store.notifications.find((n) => n.id === id && n.personId === personId);
    if (!notification) return null;
    notification.readAt ??= new Date().toISOString();
    return publicNotification(notification);
  },

  async markAllNotificationsRead(personId) {
    const now = new Date().toISOString();
    const unread = store.notifications.filter((n) => n.personId === personId && !n.readAt);
    for (const notification of unread) notification.readAt = now;
    return unread.length;
  },

  // * Sin avisos al celular en el modo demo: pushKeys() no los ofrece.
  async savePushDevice() {
    throw new Error("El modo demo no envía avisos al celular.");
  },

  async hasPushDevice() {
    return false;
  },

  async deletePushDevice() {},
};
