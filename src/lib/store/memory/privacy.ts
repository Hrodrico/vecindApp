import { PRIVACY_NOTICE_VERSION } from "@/lib/privacy";
import type { PrivacyStore } from "@/lib/store/types";
import { store } from "./state";
import { demoPersonIds } from "./demo-data";
import { conciergeShiftEnabled, demoShift, findConcierge } from "./concierges";

/** Plazos de conservación y aviso de privacidad. */
export const privacyStore: PrivacyStore = {
  async getRetentionSettings() {
    return { ...store.retention };
  },

  async setRetentionSettings(settings) {
    store.retention = { ...settings };
    return { ok: true };
  },

  async getPublicPrivacyNotice() {
    return { ...store.privacy.contact, retention: { ...store.retention } };
  },

  async setPrivacyContact(contact) {
    store.privacy.contact = { ...contact };
    return { ok: true };
  },

  /**
   * * Las personas del demo ya lo leyeron: así los E2E y la demo publicada entran directo. Una persona creada en la
   * * demo (Vecinos, Equipo) parte sin leerlo, como en la base.
   */
  async getPrivacyNoticeRead(personId) {
    return store.privacy.reads.get(personId) ?? (demoPersonIds.has(personId) ? PRIVACY_NOTICE_VERSION : null);
  },

  async readPrivacyNotice(personId, version) {
    store.privacy.reads.set(personId, version);
    return { ok: true };
  },

  async readConciergePrivacyNotice(version) {
    const shift = await demoShift();
    const concierge = shift && findConcierge(shift.conciergeId);
    if (!concierge) return { ok: false, message: "Tu turno se cerró. Identifícate de nuevo." };
    concierge.privacyNoticeRead = version;
    return { ok: true };
  },

  async getPrivacyReadSummary(version) {
    const people = store.people.filter((person) => person.active && person.role !== "concierge");
    const reads = await Promise.all(people.map((person) => privacyStore.getPrivacyNoticeRead(person.id)));
    const concierges = conciergeShiftEnabled()
      ? store.concierges.filter((c) => c.status === "approved" || c.status === "pending")
      : [];
    return {
      read: reads.filter((read) => read === version).length,
      total: people.length,
      concierges: {
        read: concierges.filter((c) => c.privacyNoticeRead === version).length,
        total: concierges.length,
      },
    };
  },
};
