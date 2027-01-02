import { isOptInToggle } from "@/lib/features";
import type { SettingsStore } from "@/lib/store/types";
import type { StoredPhoto } from "./state-types";
import { store } from "./state";

/** Módulos encendidos, ingreso seguro, auditoría y espacio en la nube. */
export const settingsStore: SettingsStore = {
  // * El modo demo no tiene cuentas: no hay passkeys ni app de códigos.
  async getLoginPasskeyEnabled() {
    return false;
  },

  async getSecureLogins() {
    return {};
  },

  async getSecureLoginUsage() {
    return { totp: 0, passkeys: 0 };
  },

  async resetSecureLogin() {
    return { ok: false, message: "En el modo demo no hay ingreso seguro que restablecer." };
  },

  // * La auditoría la escriben los triggers de la base: el modo demo no la tiene.
  async getAuditLog() {
    return { entries: [], total: 0 };
  },

  async getCloudUsage() {
    const size = (photos: Map<string, StoredPhoto>) =>
      [...photos.values()].reduce((total, photo) => total + photo.bytes.length + (photo.thumb?.bytes.length ?? 0), 0);
    // * En el modo demo no hay base: un tamaño de ejemplo, para ver el indicador.
    return {
      databaseBytes: 42_000_000,
      wallBytes: size(store.wall.photos),
      maintenanceBytes: size(store.maintenance.photos),
      petsBytes: size(store.pets.photos),
      parcelsBytes: size(store.parcels.photos),
      announcementsBytes:
        size(store.announcements.photos) +
        [...store.announcements.documents.values()].reduce((total, bytes) => total + bytes.length, 0),
      logbookBytes: size(store.logbook.photos),
      conciergesBytes: store.concierges.reduce((total, { photo }) => total + (photo?.bytes.length ?? 0), 0),
    };
  },

  async getToggleState() {
    return { disabled: store.disabledToggles, enabled: store.enabledToggles, plan: store.planToggles };
  },

  async setToggleEnabled(key, enabled) {
    // * Como en la base: las que parten apagadas se guardan en la lista de encendidas.
    const list = isOptInToggle(key) ? "enabledToggles" : "disabledToggles";
    const add = isOptInToggle(key) ? enabled : !enabled;
    store[list] = add ? [...new Set([...store[list], key])] : store[list].filter((k) => k !== key);
  },

  async setPlanToggle(key, included) {
    const others = store.planToggles.filter((k) => k !== key);
    store.planToggles = included ? [...others, key] : others;
    // * Como guard_community_plan() en la base: lo que se quita queda apagado, también si se vuelve a contratar.
    if (!included) await settingsStore.setToggleEnabled(key, false);
  },
};
