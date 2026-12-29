import { canViewParcel, isParcelOwner, parcelPickups, parcelRecipients, pickupName } from "@/lib/parcels";
import type { Parcel, ParcelRecipient } from "@/types/content";
import type { ChangeResult, ParcelsStore } from "@/lib/store/types";
import { storedPhoto, photoVersion, demoActor, notifyPeople, peopleWithRole, unitLabelOf } from "./helpers";
import { store } from "./state";
import { demoShift } from "./concierges";

/** Como drop_parcel_reminders() y drop_unclaimed_notice(): entregada o cerrada, esos avisos sobran. */
function dropParcelReminders(parcelId: string) {
  store.notifications = store.notifications.filter(
    (notification) =>
      !(
        (notification.kind === "parcel-reminder" || notification.kind === "parcel-unclaimed") &&
        notification.parcelId === parcelId
      ),
  );
}

const findParcel = (id: string) => store.parcels.parcels.find((parcel) => parcel.id === id);

const parcelGone: ChangeResult = { ok: false, message: "La encomienda no existe." };

const parcelDone: ChangeResult = { ok: false, message: "La encomienda ya no está por entregar." };

const parcelRecipientIds = (parcel: Parcel) => parcelRecipients(parcel, store.people).map((person) => person.id);

/** Como pending_parcel() en la base. */
function pendingParcel(
  id: string,
): { parcel: Parcel; error?: undefined } | { parcel?: undefined; error: ChangeResult } {
  const parcel = findParcel(id);
  if (!parcel) return { error: parcelGone };
  return parcel.status === "pending" ? { parcel } : { error: parcelDone };
}

/** Como parcel_notice(): el nombre, solo si no es de la casa. */
const parcelNotice = (parcel: Parcel) => ({
  parcelId: parcel.id,
  packages: parcel.packages,
  courier: parcel.courier,
  courierOther: parcel.courierOther ?? null,
  refrigerated: parcel.refrigerated,
  letter: parcel.letter,
  recipientName: parcel.forHolders ? parcel.recipientName : null,
});

/** Como parcel_recipient_name(): el de la persona, que debe vivir en la casa, o el escrito. */
function recipientFields(recipient: ParcelRecipient) {
  if (recipient.recipientId === undefined)
    return { recipientId: undefined, recipientName: recipient.recipientName, forHolders: true };
  const person = store.people.find(
    (p) => p.id === recipient.recipientId && p.active && p.memberships.some((m) => m.unitId === recipient.unitId),
  );
  return person ? { recipientId: person.id, recipientName: person.name, forHolders: false } : null;
}

/** Encomiendas. */
export const parcelsStore: ParcelsStore = {
  async getParcels({ viewer, own, status, from, to }) {
    return structuredClone(
      store.parcels.parcels
        .filter(
          (parcel) =>
            (own ? isParcelOwner(parcel, viewer) : canViewParcel(parcel, viewer)) &&
            (!status || parcel.status === status) &&
            (!from || new Date(parcel.receivedAt) >= from) &&
            (!to || new Date(parcel.receivedAt) < to),
        )
        .toSorted((a, b) => b.receivedAt.localeCompare(a.receivedAt)),
    );
  },

  async getParcel(id, viewer) {
    const parcel = findParcel(id);
    return parcel && canViewParcel(parcel, viewer) ? structuredClone(parcel) : null;
  },

  async registerParcel(input, expectedId) {
    const recipient = recipientFields(input);
    if (!recipient) return { ok: false, message: "El destinatario no vive en esa casa." };
    const [actor, shift] = [await demoActor(), await demoShift()];
    // * El anuncio que cumple; el de una que no se debía recibir sigue vigente.
    const expected = store.parcels.expected.find(
      (item) =>
        item.id === expectedId &&
        item.unitId === input.unitId &&
        item.personId === input.recipientId &&
        item.instruction !== "reject",
    );
    const parcel: Parcel = {
      ...input,
      ...recipient,
      important: input.letter || expected?.instruction === "important",
      id: crypto.randomUUID(),
      status: "pending",
      receivedAt: new Date().toISOString(),
      receivedConciergeId: shift?.conciergeId,
    };
    store.parcels.parcels.push(parcel);
    store.parcels.expected = store.parcels.expected.filter((item) => item !== expected);
    notifyPeople(parcelRecipientIds(parcel), { kind: "parcel-arrived", ...parcelNotice(parcel) }, actor?.id);
    return { ok: true, id: parcel.id };
  },

  async setParcelPhoto(id, photo) {
    const { parcel, error } = pendingParcel(id);
    if (error) return error;
    store.parcels.photos.set(id, storedPhoto(photo));
    parcel.photo = { width: photo.width, height: photo.height };
    return { ok: true };
  },

  async getParcelPhoto(id, viewer, thumb) {
    const parcel = findParcel(id);
    const photo = store.parcels.photos.get(id);
    return parcel && photo && canViewParcel(parcel, viewer) ? photoVersion(photo, thumb) : null;
  },

  // * Como correct_parcel(): quien ya no es destinatario deja de ver el enlace y al correcto le llega su aviso.
  async correctParcel(id, recipient) {
    const { parcel, error } = pendingParcel(id);
    if (error) return error;
    const fields = recipientFields(recipient);
    if (!fields) return { ok: false, message: "El destinatario no vive en esa casa." };
    const before = parcelRecipientIds(parcel);
    Object.assign(parcel, { ...fields, unitId: recipient.unitId, notMineAt: undefined });
    const after = parcelRecipientIds(parcel);
    if (before.length !== after.length || before.some((personId) => !after.includes(personId)))
      parcel.authorized = undefined;
    for (const notification of store.notifications)
      if (
        (notification.kind === "parcel-arrived" || notification.kind === "parcel-reminder") &&
        notification.parcelId === id &&
        !after.includes(notification.personId)
      )
        notification.resolved = "not-yours";
    notifyPeople(
      after.filter((personId) => !before.includes(personId)),
      { kind: "parcel-arrived", ...parcelNotice(parcel) },
      (await demoActor())?.id,
    );
    return { ok: true };
  },

  async rejectParcel(id) {
    const { parcel, error } = pendingParcel(id);
    if (error) return error;
    if (parcel.notMineAt) return { ok: true };
    Object.assign(parcel, { notMineAt: new Date().toISOString(), authorized: undefined });
    notifyPeople(peopleWithRole("concierge"), {
      kind: "parcel-not-mine",
      parcelId: id,
      recipientName: parcel.recipientName,
      unitLabel: unitLabelOf(parcel.unitId) ?? "",
    });
    return { ok: true };
  },

  async authorizeParcel(id, authorized) {
    const { parcel, error } = pendingParcel(id);
    if (error) return error;
    if (parcel.notMineAt) return { ok: false, message: "La conserjería está revisando para quién es esta encomienda." };
    parcel.authorized = authorized ?? undefined;
    return { ok: true };
  },

  async deliverParcel(id, personId) {
    const { parcel, error } = pendingParcel(id);
    if (error) return error;
    if (parcel.notMineAt) return { ok: false, message: "Revisa el destinatario antes de entregarla." };
    const person = parcelPickups(parcel, store.people).find((p) => p.id === personId);
    const name = personId ? person?.name : parcel.authorized?.name;
    if (!name) return { ok: false, message: "Esa persona no puede retirarla." };
    const [actor, shift] = [await demoActor(), await demoShift()];
    Object.assign(parcel, {
      status: "delivered",
      deliveredAt: new Date().toISOString(),
      deliveredToId: person?.id,
      deliveredToName: name,
      deliveredConciergeId: shift?.conciergeId,
    });
    dropParcelReminders(id);
    notifyPeople(
      parcelRecipientIds(parcel).filter((recipientId) => recipientId !== personId),
      { kind: "parcel-picked-up", ...parcelNotice(parcel), pickedUpBy: pickupName({ name }) },
      actor?.id,
    );
    return { ok: true };
  },

  async noteParcelDelivery(id, note) {
    const parcel = findParcel(id);
    if (parcel?.status !== "delivered") return parcelGone;
    parcel.deliveryNote = note;
    return { ok: true };
  },

  async closeParcel(id, reason, note) {
    const { parcel, error } = pendingParcel(id);
    if (error) return error;
    Object.assign(parcel, {
      status: "closed",
      closedAt: new Date().toISOString(),
      closeReason: reason,
      closeNote: note,
    });
    dropParcelReminders(id);
    if (!parcel.notMineAt)
      notifyPeople(
        parcelRecipientIds(parcel),
        { kind: "parcel-closed", ...parcelNotice(parcel), reason, note: note ?? null },
        (await demoActor())?.id,
      );
    return { ok: true };
  },

  async getExpectedParcels({ personId }) {
    return structuredClone(store.parcels.expected.filter((item) => !personId || item.personId === personId));
  },

  async addExpectedParcel(input, personId) {
    store.parcels.expected.push({ ...input, id: crypto.randomUUID(), personId });
    return { ok: true };
  },

  async deleteExpectedParcel(id, personId) {
    store.parcels.expected = store.parcels.expected.filter((item) => item.id !== id || item.personId !== personId);
    return { ok: true };
  },

  // * Como refuse_expected_parcel(): solo con el anuncio de quien la espera.
  async refuseExpectedParcel(id) {
    const expected = store.parcels.expected.find((item) => item.id === id && item.instruction === "reject");
    const person = store.people.find((p) => p.id === expected?.personId);
    if (!expected || !person) return { ok: false, message: "La indicación ya no existe." };
    const [actor, shift] = [await demoActor(), await demoShift()];
    const now = new Date().toISOString();
    const parcel: Parcel = {
      id: crypto.randomUUID(),
      unitId: expected.unitId,
      recipientId: person.id,
      recipientName: person.name,
      forHolders: false,
      packages: 1,
      courier: expected.courier,
      courierOther: expected.courierOther,
      description: expected.note,
      fragile: false,
      refrigerated: false,
      letter: false,
      important: false,
      status: "closed",
      receivedAt: now,
      receivedConciergeId: shift?.conciergeId,
      closedAt: now,
      closeReason: "refused",
    };
    store.parcels.expected = store.parcels.expected.filter((item) => item !== expected);
    store.parcels.parcels.push(parcel);
    notifyPeople(
      [person.id],
      { kind: "parcel-refused", ...parcelNotice(parcel), note: expected.note ?? null },
      actor?.id,
    );
    return { ok: true };
  },

  async getParcelSettings() {
    return { ...store.parcels.settings };
  },

  async setParcelSettings(settings) {
    store.parcels.settings = { ...settings };
    return { ok: true };
  },
};
