import { overlaps } from "@/lib/parking";
import { isUnitHolder } from "@/lib/residents";
import type { FrequentVisitor, Person, VisitorEntry, VisitorPass } from "@/types/content";
import { frequentCount, isActiveFrequent, MAX_FREQUENT_PLATES } from "@/lib/frequent-visitors";
import { MAX_ACTIVE_PASSES, passName } from "@/lib/visitor-passes";
import { duplicateMessages, type ChangeResult, type VisitorsStore } from "@/lib/store/types";
import { store } from "./state";
import { demoActor, notifyPeople, peopleWithRole, unitLabelOf } from "./helpers";
import { demoShift } from "./concierges";

const DAY = 24 * 60 * 60 * 1000;

/** Días de visitas que ve la vivienda, como unit_visitor_entries() en la base. */
const UNIT_VISITOR_DAYS = 30;

/** Como remove_frequent_visitors_of() en la base: quien deja la vivienda deja de dar acceso. */
export function removeFrequentVisitorsOf(personId: string, unitId?: string) {
  for (const visitor of store.frequentVisitors) {
    if (
      visitor.requestedBy === personId &&
      (unitId === undefined || visitor.unitId === unitId) &&
      isActiveFrequent(visitor)
    )
      visitor.status = "removed";
  }
}

const pendingPass = (pass: VisitorPass) => !pass.usedAt && !pass.cancelledAt;

/** Como cancel_visitor_passes_of() en la base. */
export function cancelVisitorPassesOf(personId: string, unitId?: string) {
  for (const pass of store.visitorPasses) {
    if (pass.authorizedBy === personId && (unitId === undefined || pass.unitId === unitId) && pendingPass(pass))
      pass.cancelledAt = new Date().toISOString();
  }
}

function findActiveFrequent(id: string): FrequentVisitor | undefined {
  return store.frequentVisitors.find((visitor) => visitor.id === id && isActiveFrequent(visitor));
}

const frequentGone: ChangeResult = { ok: false, message: "Esa visita frecuente ya no existe." };

export function frequentLimitReached(): ChangeResult {
  return { ok: false, message: `La vivienda llegó al máximo de ${store.frequentVisitorLimit} visitas frecuentes.` };
}

const isAdministration = (person: Person | null) => person?.role === "admin" || person?.role === "superadmin";

const frequentName = (visitor: FrequentVisitor) => `${visitor.firstName} ${visitor.lastName}`.trim();

/** Registro de visitas, acceso previo y visitas frecuentes. */
export const visitorsStore: VisitorsStore = {
  async getVisitorEntries({ unitId, from, to, open, limit }) {
    return store.visitorEntries
      .filter(
        (entry) =>
          (unitId === undefined || entry.unitId === unitId) &&
          (from === undefined || new Date(entry.enteredAt) >= from) &&
          (to === undefined || new Date(entry.enteredAt) < to) &&
          (!open || !entry.exitedAt),
      )
      .toSorted((a, b) => b.enteredAt.localeCompare(a.enteredAt))
      .slice(0, limit);
  },

  // * Repite unit_visitor_entries(): 30 días como máximo y sin los datos que solo ve la caseta.
  async getUnitVisitorEntries(unitId, from) {
    const since = Math.max(from.getTime(), Date.now() - UNIT_VISITOR_DAYS * DAY);
    return store.visitorEntries
      .filter((entry) => entry.unitId === unitId && new Date(entry.enteredAt).getTime() >= since)
      .toSorted((a, b) => b.enteredAt.localeCompare(a.enteredAt))
      .map((entry) => ({
        ...entry,
        rut: undefined,
        foreignId: undefined,
        phone: undefined,
        notes: undefined,
        entryConciergeId: undefined,
        exitConciergeId: undefined,
      }));
  },

  async getVisitorPasses({ id, unitId, from, to }) {
    return structuredClone(
      store.visitorPasses
        .filter(
          (pass) =>
            (id === undefined || pass.id === id) &&
            (unitId === undefined || pass.unitId === unitId) &&
            (from === undefined || pass.visitOn >= from) &&
            (to === undefined || pass.visitOn <= to),
        )
        .toSorted((a, b) => a.visitOn.localeCompare(b.visitOn) || a.firstName.localeCompare(b.firstName, "es")),
    );
  },

  async createVisitorPass(input, personId, today) {
    const active = store.visitorPasses.filter(
      (pass) => pass.unitId === input.unitId && pass.visitOn >= today && pendingPass(pass),
    );
    if (active.length >= MAX_ACTIVE_PASSES)
      return {
        ok: false,
        message: `La vivienda ya tiene ${MAX_ACTIVE_PASSES} visitas autorizadas. Anula alguna para agregar otra.`,
      };
    const repeated = active.some(
      (pass) => pass.visitOn === input.visitOn && pass.rut === input.rut && pass.foreignId === input.foreignId,
    );
    if (repeated) return { ok: false, message: duplicateMessages.visitorPass };
    const id = crypto.randomUUID();
    store.visitorPasses.push({ ...input, id, authorizedBy: personId });
    if (input.company)
      notifyPeople(
        peopleWithRole("admin"),
        {
          kind: "contractor-authorized",
          unitLabel: unitLabelOf(input.unitId) ?? input.unitId,
          company: input.company,
          visitorName: passName(input),
          visitOn: input.visitOn,
        },
        personId,
      );
    return { ok: true, id };
  },

  async cancelVisitorPass(id) {
    const pass = store.visitorPasses.find((p) => p.id === id);
    if (!pass || !pendingPass(pass)) return { ok: false, message: "Esa autorización ya se usó o se anuló." };
    pass.cancelledAt = new Date().toISOString();
    return { ok: true };
  },

  async getFrequentVisitors({ unitId, statuses }) {
    return structuredClone(
      store.frequentVisitors
        .filter((visitor) => (unitId === undefined || visitor.unitId === unitId) && statuses.includes(visitor.status))
        .toSorted((a, b) => a.firstName.localeCompare(b.firstName, "es") || a.lastName.localeCompare(b.lastName, "es")),
    );
  },

  async requestFrequentVisitor({ plates, ...input }, actor) {
    if (frequentCount(store.frequentVisitors, input.unitId) >= store.frequentVisitorLimit)
      return frequentLimitReached();
    if (plates.length > MAX_FREQUENT_PLATES)
      return { ok: false, message: `Como máximo ${MAX_FREQUENT_PLATES} patentes por visita frecuente.` };
    const repeated = store.frequentVisitors.some(
      (v) =>
        v.unitId === input.unitId &&
        isActiveFrequent(v) &&
        ((input.rut && v.rut === input.rut) || (input.foreignId && v.foreignId === input.foreignId)),
    );
    if (repeated) return { ok: false, message: duplicateMessages.frequentVisitor };
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    store.frequentVisitors.push({
      ...input,
      id,
      status: actor.admin ? "approved" : "pending",
      plates: plates.map((plate) => ({ id: crypto.randomUUID(), plate, approved: actor.admin })),
      ...(actor.admin ? { reviewedAt: now } : { requestedBy: actor.personId }),
      createdAt: now,
    });
    if (!actor.admin)
      notifyPeople(
        peopleWithRole("admin"),
        {
          kind: "frequent-requested",
          unitLabel: unitLabelOf(input.unitId) ?? input.unitId,
          visitorName: `${input.firstName} ${input.lastName}`.trim(),
        },
        actor.personId,
      );
    return { ok: true, id };
  },

  async addFrequentVisitorPlate(id, plate, actor) {
    const visitor = findActiveFrequent(id);
    if (!visitor) return frequentGone;
    if (visitor.plates.length >= MAX_FREQUENT_PLATES)
      return { ok: false, message: `Como máximo ${MAX_FREQUENT_PLATES} patentes por visita frecuente.` };
    if (visitor.plates.some((p) => p.plate === plate))
      return { ok: false, message: "Esa patente ya está en la visita frecuente." };
    visitor.plates.push({ id: crypto.randomUUID(), plate, approved: actor.admin });
    if (!actor.admin && visitor.status === "approved")
      notifyPeople(
        peopleWithRole("admin"),
        {
          kind: "frequent-plate-requested",
          unitLabel: unitLabelOf(visitor.unitId) ?? visitor.unitId,
          visitorName: frequentName(visitor),
          plate,
        },
        actor.personId,
      );
    return { ok: true };
  },

  async removeFrequentVisitorPlate(plateId) {
    const visitor = store.frequentVisitors.find((v) => isActiveFrequent(v) && v.plates.some((p) => p.id === plateId));
    if (!visitor) return { ok: false, message: "Esa patente ya no existe." };
    const plate = visitor.plates.find((p) => p.id === plateId);
    visitor.plates = visitor.plates.filter((p) => p.id !== plateId);
    const actor = await demoActor();
    if (plate && actor && !isAdministration(actor))
      notifyPeople(
        peopleWithRole("admin"),
        {
          kind: "frequent-plate-removed",
          unitLabel: unitLabelOf(visitor.unitId) ?? visitor.unitId,
          visitorName: frequentName(visitor),
          plate: plate.plate,
        },
        actor.id,
      );
    return { ok: true };
  },

  async removeFrequentVisitor(id, actor) {
    const visitor = findActiveFrequent(id);
    if (!visitor) return frequentGone;
    visitor.status = "removed";
    if (!actor.admin)
      notifyPeople(
        peopleWithRole("admin"),
        {
          kind: "frequent-removed",
          unitLabel: unitLabelOf(visitor.unitId) ?? visitor.unitId,
          visitorName: frequentName(visitor),
        },
        actor.personId,
      );
    return { ok: true };
  },

  async reviewFrequentVisitor(id, approve, note) {
    const visitor = findActiveFrequent(id);
    if (!visitor) return frequentGone;
    visitor.plates = approve
      ? visitor.plates.map((p) => ({ ...p, approved: true }))
      : visitor.plates.filter((p) => p.approved);
    const wasPending = visitor.status === "pending";
    if (wasPending) visitor.status = approve ? "approved" : "rejected";
    visitor.reviewedAt = new Date().toISOString();
    visitor.reviewNote = note;
    if (wasPending)
      notifyPeople([visitor.requestedBy], {
        kind: "frequent-reviewed",
        unitLabel: unitLabelOf(visitor.unitId) ?? visitor.unitId,
        visitorName: frequentName(visitor),
        approved: approve,
        note: note ?? null,
      });
    return { ok: true };
  },

  async getFrequentVisitorLimit() {
    return store.frequentVisitorLimit;
  },

  async setFrequentVisitorLimit(limit) {
    store.frequentVisitorLimit = limit;
    return { ok: true };
  },

  async findLastVisitor({ plate, rut, foreignId }) {
    return (
      store.visitorEntries
        .filter(
          (entry) =>
            !entry.unidentified &&
            ((plate && entry.plate === plate) ||
              (rut && entry.rut === rut) ||
              (foreignId && entry.foreignId === foreignId)),
        )
        .toSorted((a, b) => b.enteredAt.localeCompare(a.enteredAt))[0] ?? null
    );
  },

  async createVisitorOccupancy({ unitId, spotId, personId, startsAt, endsAt, countsTowardLimit }) {
    const taken = store.reservations.some(
      (r) => !r.cancelledAt && r.spotId === spotId && new Date(r.startsAt) < endsAt && startsAt < new Date(r.endsAt),
    );
    if (taken) return { ok: false, reason: "taken" };
    const id = crypto.randomUUID();
    store.reservations.push({
      id,
      spotId,
      unitId,
      residentId: personId,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      createdAt: startsAt.toISOString(),
      ...(countsTowardLimit ? {} : { countsTowardLimit: false }),
    });
    return { ok: true, reservationId: id };
  },

  async registerVisitorEntry(input, now) {
    const shift = await demoShift(now);
    // * Como use_visitor_pass(): un solo uso, salvo una empresa, que puede llegar en varios vehículos.
    const pass = input.visitorPassId ? store.visitorPasses.find((p) => p.id === input.visitorPassId) : undefined;
    if (input.visitorPassId && (!pass || pass.cancelledAt || (pass.usedAt && !pass.company)))
      throw new Error("Esa autorización no sirve para este ingreso.");
    const entry: VisitorEntry = {
      ...input,
      id: crypto.randomUUID(),
      enteredAt: now.toISOString(),
      ...(shift && { entryConciergeId: shift.conciergeId }),
    };
    store.visitorEntries.push(entry);
    if (pass) {
      pass.usedAt ??= entry.enteredAt;
      if (pass.skipCall && !entry.frequentVisitorId)
        notifyPeople([pass.authorizedBy], {
          kind: "pass-arrived",
          visitorName: passName(pass),
          unitLabel: unitLabelOf(entry.unitId) ?? entry.unitId,
        });
    }
    // * Como notify_frequent_arrived(): a los titulares de la casa.
    if (entry.frequentVisitorId)
      notifyPeople(
        store.people
          .filter(
            (person) =>
              person.active && person.memberships.some((m) => m.unitId === entry.unitId && isUnitHolder(m.relation)),
          )
          .map((person) => person.id),
        {
          kind: "frequent-arrived",
          visitorName: [entry.firstName, entry.lastName].filter(Boolean).join(" "),
          unitLabel: unitLabelOf(entry.unitId) ?? entry.unitId,
        },
      );
    return entry;
  },

  async registerVisitorExit(id, now) {
    const entry = store.visitorEntries.find((e) => e.id === id);
    if (!entry || entry.exitedAt) return null;
    entry.exitedAt = now.toISOString();
    const shift = await demoShift(now);
    if (shift) entry.exitConciergeId = shift.conciergeId;
    // * Solo la reserva en curso: una futura no se toca (la visita podría volver).
    const reservation = store.reservations.find((r) => r.id === entry.reservationId);
    const ongoing =
      reservation &&
      !reservation.cancelledAt &&
      new Date(reservation.startsAt) <= now &&
      new Date(reservation.endsAt) > now;
    if (ongoing) reservation.endsAt = now.toISOString();
    return { released: Boolean(ongoing) };
  },

  async extendVisitorStay(id, until, note, now) {
    const entry = store.visitorEntries.find((e) => e.id === id);
    const reservation = store.reservations.find((r) => r.id === entry?.reservationId);
    if (!entry || entry.exitedAt || !reservation || reservation.cancelledAt || until <= now) return "not-found";
    const start = new Date(reservation.startsAt);
    const taken = store.reservations.some(
      (r) =>
        r.id !== reservation.id &&
        !r.cancelledAt &&
        r.spotId === reservation.spotId &&
        overlaps(start, until, new Date(r.startsAt), new Date(r.endsAt)),
    );
    if (taken) return "taken";
    reservation.endsAt = until.toISOString();
    if (note) entry.notes = entry.notes ? `${entry.notes}\n${note}` : note;
    return "ok";
  },
};
