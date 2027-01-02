import type { Concierge, ConciergePasskeyPurpose, ConciergeShiftRecord } from "@/types/content";
import { localDate } from "@/lib/datetime";
import { CONCIERGE_SHIFT_COOKIE, conciergeName, nextShiftChange, pinError } from "@/lib/concierges";
import {
  duplicateMessages,
  type ChangeResult,
  type ConciergeShiftResult,
  type ConciergesStore,
} from "@/lib/store/types";
import type { StoredConcierge, StoredShift, StoredPasskeyRequest } from "./state-types";
import { config } from "./demo-data";
import { store } from "./state";
import { notifyPeople, peopleWithRole, photoVersion, storedPhoto } from "./helpers";

/** Como concierge_shift_enabled(): contratado y encendido en Administración. */
export const conciergeShiftEnabled = () =>
  config.features.conciergeShift && store.enabledToggles.includes("conciergeShift");

/** Como concierge_fingerprint_enabled(): la huella necesita además el conserje de turno. */
const conciergeFingerprintEnabled = () =>
  conciergeShiftEnabled() &&
  config.features.conciergeFingerprint &&
  store.enabledToggles.includes("conciergeFingerprint");

const PASSKEY_REQUEST_MS = 2 * 60_000;

/** Como open_concierge_passkey_request(): el QR sin usar, vigente, encendido y con el conserje en la lista. */
export function openPasskeyRequest(
  id: string,
  purpose: ConciergePasskeyPurpose,
): { ok: true; request: StoredPasskeyRequest; concierge: StoredConcierge } | { ok: false; message: string } {
  const request = store.conciergePasskeyRequests.find((r) => r.id === id && r.purpose === purpose);
  if (!request || request.completedAt || new Date(request.expiresAt) <= new Date())
    return { ok: false, message: "El QR venció o ya se usó. Pide uno nuevo en la caseta." };
  if (!conciergeFingerprintEnabled()) return { ok: false, message: "La huella está apagada: usa tu PIN." };
  const concierge = findConcierge(request.conciergeId);
  if (!concierge || (concierge.status !== "approved" && concierge.status !== "pending"))
    return { ok: false, message: "Ese conserje ya no está en la lista." };
  return { ok: true, request, concierge };
}

/**
 * * El turno de este equipo: la cookie de la caseta (en la base, la cabecera x-concierge-shift), si sigue
 * * abierto y el interruptor está encendido. Fuera de una petición (tests unitarios) no hay turno.
 */
export async function demoShift(at?: Date): Promise<StoredShift | null> {
  if (!conciergeShiftEnabled()) return null;
  try {
    const { cookies } = await import("next/headers");
    const id = (await cookies()).get(CONCIERGE_SHIFT_COOKIE)?.value;
    const now = at ?? (await demoNow());
    const shift = store.conciergeShifts.find((s) => s.id === id);
    return shift && !shift.endedAt && new Date(shift.endsAt) > now ? shift : null;
  } catch {
    return null;
  }
}

/**
 * * La hora en una petición: como createSupabaseClient(), connection() antes de leerla (Cache Components no deja
 * * leer `new Date()` al prerenderizar). Fuera de una petición (tests unitarios), la hora sin más.
 */
async function demoNow(): Promise<Date> {
  try {
    const { connection } = await import("next/server");
    await connection();
  } catch {
    // * Sin petición: nada que marcar como dinámico.
  }
  return new Date();
}

export const findConcierge = (id: string) => store.concierges.find((c) => c.id === id);

export function openShift(concierge: StoredConcierge): ConciergeShiftResult {
  const now = new Date();
  const shift: StoredShift = {
    id: crypto.randomUUID(),
    conciergeId: concierge.id,
    startedAt: now.toISOString(),
    endsAt: nextShiftChange(now, store.conciergeSettings.shiftTimes, config.timeZone).toISOString(),
  };
  store.conciergeShifts.push(shift);
  return { ok: true, shiftId: shift.id, name: conciergeName(concierge) };
}

/** Como concierge_shift_history(): los turnos que empezaron en el período, en orden. */
export function shiftRecords({ from = "", to = "9999" } = {}): ConciergeShiftRecord[] {
  return store.conciergeShifts
    .filter(({ startedAt }) => startedAt >= from && startedAt < to)
    .flatMap(({ id, conciergeId, startedAt, endsAt, endedAt }) => {
      const concierge = findConcierge(conciergeId);
      if (!concierge) return [];
      const { kind } = concierge;
      return [{ id, conciergeId, name: conciergeName(concierge), kind, startedAt, endsAt, endedAt: endedAt ?? null }];
    })
    .toSorted((a, b) => a.startedAt.localeCompare(b.startedAt));
}

function pinLengthError(pin: string): ConciergeShiftResult | null {
  return pinError(pin, store.conciergeSettings.pinLength)
    ? { ok: false, message: "El PIN no tiene el largo correcto." }
    : null;
}

function closeShiftsOf(conciergeId: string) {
  const endedAt = new Date().toISOString();
  for (const shift of store.conciergeShifts)
    if (shift.conciergeId === conciergeId && !shift.endedAt) shift.endedAt = endedAt;
}

const conciergeGone: ChangeResult = { ok: false, message: "Ya no existe. Recarga la página." };

/** Conserje de turno y huella. */
export const conciergesStore: ConciergesStore = {
  async getConciergeRoster() {
    if (!conciergeShiftEnabled()) return [];
    const now = await demoNow();
    return store.concierges
      .filter((c) => c.status === "approved" || c.status === "pending")
      .map((c) => ({
        id: c.id,
        name: conciergeName(c),
        pending: c.status === "pending",
        hasPin: Boolean(c.pin),
        lockedUntil: c.lockedUntil && new Date(c.lockedUntil) > now ? c.lockedUntil : null,
        hasPasskey: Boolean(c.passkey),
        privacyNoticeRead: c.privacyNoticeRead ?? null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
  },

  async getConciergeShift() {
    const shift = await demoShift();
    const concierge = shift && findConcierge(shift.conciergeId);
    if (!shift || !concierge) return null;
    return {
      id: shift.id,
      conciergeId: concierge.id,
      name: conciergeName(concierge),
      pending: concierge.status === "pending",
      endsAt: shift.endsAt,
      privacyNoticeRead: concierge.privacyNoticeRead ?? null,
    };
  },

  async startConciergeShift(conciergeId, pin) {
    const concierge = findConcierge(conciergeId);
    if (!concierge || (concierge.status !== "approved" && concierge.status !== "pending"))
      return { ok: false, message: "Ese conserje ya no está en la lista." };
    const lengthError = pinLengthError(pin);
    if (lengthError) return lengthError;
    const now = new Date();
    if (!concierge.pin) concierge.pin = pin;
    else if (concierge.lockedUntil && new Date(concierge.lockedUntil) > now)
      return {
        ok: false,
        message: "PIN bloqueado por intentos fallidos. Espera unos minutos o pide que lo restablezcan.",
      };
    else if (concierge.pin !== pin) {
      concierge.failedAttempts += 1;
      if (concierge.failedAttempts >= 5) {
        concierge.failedAttempts = 0;
        concierge.lockedUntil = new Date(now.getTime() + 15 * 60_000).toISOString();
      }
      return { ok: false, message: "PIN incorrecto." };
    }
    concierge.failedAttempts = 0;
    concierge.lockedUntil = null;
    return openShift(concierge);
  },

  async registerConciergeReplacement(input, pin) {
    const lengthError = pinLengthError(pin);
    if (lengthError) return lengthError;
    const existing = store.concierges.find((c) => c.rut === input.rut);
    if (existing)
      return {
        ok: false,
        message:
          existing.status === "approved" || existing.status === "pending"
            ? "Ya estás registrado: elige tu nombre en la lista."
            : "Tu registro está dado de baja: pide a la administración que te reactive.",
      };
    const concierge: StoredConcierge = {
      ...input,
      id: crypto.randomUUID(),
      status: "pending",
      kind: "replacement",
      pin,
      failedAttempts: 0,
      lockedUntil: null,
      createdAt: new Date().toISOString(),
    };
    store.concierges.push(concierge);
    const committee = store.enabledToggles.includes("conciergeCommitteeManage")
      ? store.people.filter((p) => p.role === "committee" && p.active && p.committeeResponsible).map((p) => p.id)
      : [];
    notifyPeople([...peopleWithRole("admin"), ...committee], {
      kind: "concierge-pending",
      name: conciergeName(concierge),
    });
    return openShift(concierge);
  },

  async endConciergeShift() {
    const shift = await demoShift();
    if (shift) shift.endedAt = new Date().toISOString();
  },

  async getConciergeNames() {
    return Object.fromEntries(store.concierges.map((c) => [c.id, conciergeName(c)]));
  },

  async getConcierges() {
    const now = await demoNow();
    // * Como list_concierges(): nunca el PIN, solo si lo tiene.
    return store.concierges.map((c): Concierge => ({
      id: c.id,
      rut: c.rut,
      firstName: c.firstName,
      lastName: c.lastName,
      status: c.status,
      hasPin: Boolean(c.pin),
      lockedUntil: c.lockedUntil && new Date(c.lockedUntil) > now ? c.lockedUntil : null,
      createdAt: c.createdAt,
      hasPasskey: Boolean(c.passkey),
      kind: c.kind,
      photo: c.photo?.version ?? null,
    }));
  },

  async createConcierge(input, kind) {
    if (store.concierges.some((c) => c.rut === input.rut)) return { ok: false, message: duplicateMessages.concierge };
    store.concierges.push({
      ...input,
      id: crypto.randomUUID(),
      status: "approved",
      kind,
      failedAttempts: 0,
      lockedUntil: null,
      createdAt: new Date().toISOString(),
    });
    return { ok: true };
  },

  async updateConcierge(id, input, kind) {
    const concierge = findConcierge(id);
    if (!concierge) return conciergeGone;
    if (store.concierges.some((c) => c.id !== id && c.rut === input.rut))
      return { ok: false, message: duplicateMessages.concierge };
    Object.assign(concierge, input, { kind });
    return { ok: true };
  },

  async setConciergePhoto(id, photo) {
    const concierge = findConcierge(id);
    if (!concierge) return conciergeGone;
    concierge.photo = photo && { ...storedPhoto({ ...photo, sortOrder: 0 }), version: crypto.randomUUID() };
    return { ok: true };
  },

  async getConciergePhoto(id, manager) {
    const visible = manager || (await conciergesStore.getConciergesOnDuty()).some((item) => item.id === id);
    const photo = visible && findConcierge(id)?.photo;
    return photo ? photoVersion(photo) : null;
  },

  // * Como concierges_on_duty(): de turno ahora o con un turno que empezó hoy; solo el primer nombre.
  async getConciergesOnDuty() {
    if (
      !conciergeShiftEnabled() ||
      !config.features.conciergeOnDuty ||
      !store.enabledToggles.includes("conciergeOnDuty")
    )
      return [];
    const now = await demoNow();
    const today = localDate(now, config.timeZone);
    return store.concierges
      .filter((c) => c.status === "approved" || c.status === "pending")
      .flatMap((c) => {
        const shifts = store.conciergeShifts.filter((shift) => shift.conciergeId === c.id);
        const until = shifts
          .filter((shift) => !shift.endedAt && new Date(shift.endsAt) > now)
          .map((shift) => shift.endsAt)
          .toSorted()
          .at(-1);
        const cameToday = shifts.some((shift) => localDate(new Date(shift.startedAt), config.timeZone) === today);
        if (!until && !cameToday) return [];
        const startedAt = shifts.at(-1)!.startedAt;
        const item = { id: c.id, firstName: c.firstName.split(" ")[0], kind: c.kind, photo: c.photo?.version ?? null };
        return [{ startedAt, item: { ...item, until: until ?? null } }];
      })
      .toSorted(
        (a, b) => (b.item.until ?? "").localeCompare(a.item.until ?? "") || b.startedAt.localeCompare(a.startedAt),
      )
      .map(({ item }) => item);
  },

  async getConciergeShiftHistory({ from, to }) {
    return { shifts: shiftRecords({ from, to }), firstShiftAt: shiftRecords()[0]?.startedAt ?? null };
  },

  async reviewConcierge(id, approve) {
    const concierge = findConcierge(id);
    if (!concierge || concierge.status !== "pending") return { ok: false, message: "Ese reemplazo ya fue revisado." };
    concierge.status = approve ? "approved" : "rejected";
    if (!approve) closeShiftsOf(id);
    return { ok: true };
  },

  async setConciergeActive(id, active) {
    const concierge = findConcierge(id);
    if (!concierge) return conciergeGone;
    concierge.status = active ? "approved" : "inactive";
    if (!active) closeShiftsOf(id);
    return { ok: true };
  },

  async resetConciergePin(id) {
    const concierge = findConcierge(id);
    if (!concierge) return conciergeGone;
    concierge.pin = undefined;
    concierge.failedAttempts = 0;
    concierge.lockedUntil = null;
    return { ok: true };
  },

  async getConciergeSettings() {
    return { ...store.conciergeSettings, shiftTimes: [...store.conciergeSettings.shiftTimes] };
  },

  async setConciergeSettings(settings) {
    // * Como la base: otro largo deja inválidos los PIN que había, así que se borran.
    if (settings.pinLength !== store.conciergeSettings.pinLength)
      for (const concierge of store.concierges) concierge.pin = undefined;
    store.conciergeSettings = { ...settings, shiftTimes: [...settings.shiftTimes] };
    return { ok: true };
  },

  async getBoothTerm() {
    return store.boothTerm;
  },

  async setBoothTerm(term) {
    store.boothTerm = term;
    return { ok: true };
  },

  async getWorkInsurance() {
    return { ...store.workInsurance };
  },

  async setWorkInsurance(insurance) {
    store.workInsurance = { ...insurance };
    return { ok: true };
  },

  async getUnidentifiedConciergeActions() {
    // * En el modo demo no hay auditoría de la cuenta de conserjería.
    return 0;
  },

  async createConciergePasskeyRequest(conciergeId, purpose) {
    if (!conciergeFingerprintEnabled()) return { ok: false, message: "La huella está apagada: usa tu PIN." };
    const concierge = findConcierge(conciergeId);
    if (!concierge || (concierge.status !== "approved" && concierge.status !== "pending"))
      return { ok: false, message: "Ese conserje ya no está en la lista." };
    if (purpose === "register" && (await demoShift())?.conciergeId !== conciergeId)
      return { ok: false, message: "Identifícate con tu PIN antes de registrar tu huella." };
    if (purpose === "verify" && !concierge.passkey)
      return { ok: false, message: "Aún no registras tu huella: usa tu PIN." };
    const now = await demoNow();
    // * Un QR a la vez por conserje (en la base, por cuenta de la caseta; el modo demo no distingue cuentas).
    store.conciergePasskeyRequests = store.conciergePasskeyRequests.filter(
      (r) => r.completedAt || r.conciergeId !== conciergeId,
    );
    const request: StoredPasskeyRequest = {
      id: crypto.randomUUID(),
      conciergeId,
      purpose,
      challenge: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url"),
      expiresAt: new Date(now.getTime() + PASSKEY_REQUEST_MS).toISOString(),
    };
    store.conciergePasskeyRequests.push(request);
    return { ok: true, id: request.id, expiresAt: request.expiresAt };
  },

  async getConciergePasskeyRequestStatus(id) {
    const request = store.conciergePasskeyRequests.find((r) => r.id === id);
    const concierge = request && findConcierge(request.conciergeId);
    if (!request || !concierge) return { status: "expired" };
    if (request.completedAt)
      return {
        status: "done",
        purpose: request.purpose,
        shiftId: request.shiftId ?? null,
        conciergeId: concierge.id,
        name: conciergeName(concierge),
      };
    return { status: new Date(request.expiresAt) > (await demoNow()) ? "pending" : "expired" };
  },

  async removeConciergePasskey(conciergeId) {
    const concierge = findConcierge(conciergeId);
    if (!concierge) return conciergeGone;
    if (!concierge.passkey) return { ok: false, message: "Ese conserje ya no tiene huella." };
    concierge.passkey = undefined;
    return { ok: true };
  },
};
