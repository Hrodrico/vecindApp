import type { SystemTasks } from "@/lib/system-types";
import { conciergeName } from "@/lib/concierges";
import { store } from "./state";
import { openPasskeyRequest, findConcierge, openShift } from "./concierges";

/**
 * Tareas del sistema en el modo demo: la huella del conserje funciona de verdad. No hay archivos que limpiar (las fotos
 * viven con su ficha) ni avisos al celular.
 */
export const memorySystem: SystemTasks = {
  files: { remove: async () => ({ ok: true }) },
  getExpiredMaintenancePhotos: async () => [],
  forgetMaintenancePhotos: async () => 0,
  getOrphanPhotoFiles: async () => [],
  getPushDeliveries: async () => [],
  forgetPushDevices: async () => {},

  async getConciergePasskeyRequest(id) {
    const request = store.conciergePasskeyRequests.find((r) => r.id === id);
    const concierge = request && findConcierge(request.conciergeId);
    if (!request || !concierge) return null;
    const open = openPasskeyRequest(id, request.purpose);
    return {
      id,
      purpose: request.purpose,
      challenge: request.challenge,
      conciergeId: concierge.id,
      firstName: concierge.firstName,
      name: conciergeName(concierge),
      status: request.completedAt ? "done" : open.ok ? "pending" : "expired",
      credential: concierge.passkey ?? null,
    };
  },

  async completeConciergePasskeyRegistration(id, credential) {
    const open = openPasskeyRequest(id, "register");
    if (!open.ok) return open;
    if (store.concierges.some((c) => c.id !== open.concierge.id && c.passkey?.id === credential.id))
      return { ok: false, message: "Esa huella ya está registrada para otro conserje." };
    open.concierge.passkey = { ...credential };
    open.request.completedAt = new Date().toISOString();
    return { ok: true };
  },

  async completeConciergePasskeyVerification(id, credentialId, signCount) {
    const open = openPasskeyRequest(id, "verify");
    if (!open.ok) return open;
    const { passkey } = open.concierge;
    if (!passkey || passkey.id !== credentialId)
      return { ok: false, message: "Esa huella no es la registrada para este conserje." };
    passkey.signCount = Math.max(passkey.signCount, signCount);
    const shift = openShift(open.concierge);
    if (!shift.ok) return shift;
    open.request.completedAt = new Date().toISOString();
    open.request.shiftId = shift.shiftId;
    return { ok: true };
  },
};
