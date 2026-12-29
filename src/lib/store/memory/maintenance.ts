import { BLOCKED_MESSAGE } from "@/lib/residents";
import type { MaintenanceRequest } from "@/types/content";
import { canSeeMaintenance, isPending } from "@/lib/maintenance";
import type { MaintenanceViewer, MaintenanceStore } from "@/lib/store/types";
import type { StoredMaintenance } from "./state-types";
import { storedPhoto, photoVersion, demoActor, notifyPeople, peopleWithRole, unitLabelOf } from "./helpers";
import { store } from "./state";

/** Sin proveedor ni costo para quien no gestiona (en la base, RLS de maintenance_costs). */
function forViewer({ supporters, ...request }: StoredMaintenance, viewer: MaintenanceViewer): MaintenanceRequest {
  const copy = {
    ...structuredClone(request),
    supportCount: supporters.length,
    supportedByMe: supporters.includes(viewer.id),
  };
  if (viewer.manager) return copy;
  // * Como en la base: quién reportó, quién escribió y el costo solo los ve la gestión (o esa misma persona).
  const own = (id?: string) => (id === viewer.id ? id : undefined);
  return {
    ...copy,
    cost: undefined,
    reporterName: undefined,
    reporterId: own(copy.reporterId),
    comments: copy.comments.map((comment) => ({ ...comment, authorId: own(comment.authorId) })),
  };
}

function findMaintenance(id: string): StoredMaintenance | undefined {
  return store.maintenance.requests.find((request) => request.id === id);
}

/** Solicitudes de mantención. */
export const maintenanceStore: MaintenanceStore = {
  async getMaintenanceRequests({ viewer, statuses, scope, page, perPage }) {
    const visible = store.maintenance.requests
      .filter((r) => canSeeMaintenance(r, viewer) && statuses.includes(r.status) && (!scope || r.scope === scope))
      // * Urgentes primero y luego las más recientes (igual que la consulta de Supabase).
      .toSorted((a, b) =>
        a.priority === b.priority ? b.createdAt.localeCompare(a.createdAt) : a.priority === "urgent" ? -1 : 1,
      );
    const requests = visible
      .slice((page - 1) * perPage, page * perPage)
      .map((r) => ({ ...forViewer(r, viewer), updates: [], comments: [] }));
    return { requests, total: visible.length };
  },

  async getMaintenanceRequest(id, viewer) {
    const request = findMaintenance(id);
    return request && canSeeMaintenance(request, viewer) ? forViewer(request, viewer) : null;
  },

  async createMaintenanceRequest(input, reporter) {
    const id = crypto.randomUUID();
    store.maintenance.requests.push({
      ...input,
      id,
      status: "open",
      reporterId: reporter.id,
      reporterName: reporter.name,
      createdAt: new Date().toISOString(),
      photos: [],
      updates: [],
      comments: [],
      supporters: [],
    });
    if (input.priority === "urgent")
      notifyPeople(
        peopleWithRole("admin"),
        { kind: "maintenance-urgent", requestId: id, title: input.title, unitLabel: unitLabelOf(input.unitId) },
        reporter.id,
      );
    return id;
  },

  async addMaintenancePhoto(requestId, photo, kind = "report") {
    const request = findMaintenance(requestId);
    if (!request) throw new Error("La solicitud no existe.");
    const id = crypto.randomUUID();
    store.maintenance.photos.set(id, { requestId, ...storedPhoto(photo) });
    request.photos.push({ id, width: photo.width, height: photo.height, sortOrder: photo.sortOrder, kind });
  },

  async getMaintenancePhoto(photoId, thumb) {
    const photo = store.maintenance.photos.get(photoId);
    return photo ? photoVersion(photo, thumb) : null;
  },

  // * Como change_maintenance_status() y el trigger de la base: fechas según el estado e historial.
  async changeMaintenanceStatus(id, change, author) {
    const request = findMaintenance(id);
    if (!request) return { ok: false, message: "La solicitud ya no existe." };
    const now = new Date().toISOString();
    if (change.status === "in_progress" && !request.startedAt) request.startedAt = now;
    request.resolvedAt = change.status === "resolved" || change.status === "discarded" ? now : undefined;
    // * Al reabrirse, la confirmación anterior ya no vale (trigger set_maintenance_author).
    if (isPending(change.status)) {
      request.confirmedAt = undefined;
      request.confirmedByReporter = undefined;
    }
    request.status = change.status;
    if (change.assignee) request.assignee = change.assignee;
    request.updates.push({
      id: crypto.randomUUID(),
      status: change.status,
      note: change.note,
      authorName: author.name,
      createdAt: now,
    });
    if (change.provider !== undefined || change.amount !== undefined) {
      request.cost = {
        provider: change.provider ?? request.cost?.provider,
        amount: change.amount ?? request.cost?.amount,
      };
    }
    const actor = await demoActor();
    notifyPeople(
      [request.reporterId],
      {
        kind: "maintenance-status",
        requestId: id,
        title: request.title,
        status: change.status,
        note: change.note ?? null,
      },
      actor?.id,
    );
    return { ok: true };
  },

  async updateMaintenanceDetails(id, details) {
    const request = findMaintenance(id);
    if (!request) return { ok: false, message: "La solicitud ya no existe." };
    Object.assign(request, details, { unitId: details.scope === "unit" ? details.unitId : undefined });
    return { ok: true };
  },

  // * Lo mismo que las políticas de maintenance_supports: solo comunes pendientes.
  async setMaintenanceSupport(requestId, personId, supported) {
    // * Como reject_blocked_author() en la base: una persona bloqueada no apoya.
    if (supported && store.blocked.includes(personId)) return { ok: false, message: BLOCKED_MESSAGE };
    const request = findMaintenance(requestId);
    if (!request || request.scope !== "common" || !isPending(request.status))
      return { ok: false, message: "Solo se apoya un problema común pendiente." };
    request.supporters = request.supporters.filter((id) => id !== personId);
    if (supported) request.supporters.push(personId);
    return { ok: true };
  },

  async addMaintenanceComment(requestId, body, author) {
    if (store.blocked.includes(author.id)) return { ok: false, message: BLOCKED_MESSAGE };
    const request = findMaintenance(requestId);
    if (!request) return { ok: false, message: "La solicitud ya no existe." };
    request.comments.push({
      id: crypto.randomUUID(),
      body,
      authorId: author.id,
      // * Como set_maintenance_author(): el nombre de un vecino lo leería todo el condominio.
      authorName: author.manager ? author.name : undefined,
      byReporter: author.id === request.reporterId,
      createdAt: new Date().toISOString(),
    });
    if (author.manager)
      notifyPeople(
        [request.reporterId],
        { kind: "maintenance-reply", requestId, title: request.title, message: body.slice(0, 300) },
        author.id,
      );
    return { ok: true };
  },

  // * Como edit_own_maintenance() y withdraw_own_maintenance(): solo quien reportó y mientras siga abierta.
  async editOwnMaintenance(requestId, personId, input) {
    const request = findMaintenance(requestId);
    if (!request || request.reporterId !== personId || request.status !== "open")
      return { ok: false, message: "Solo quien la reportó la edita, y mientras siga abierta." };
    Object.assign(request, input);
    return { ok: true };
  },

  async withdrawOwnMaintenance(requestId, personId) {
    const request = findMaintenance(requestId);
    if (!request || request.reporterId !== personId || request.status !== "open")
      return { ok: false, message: "Solo quien la reportó la retira, y mientras siga abierta." };
    const now = new Date().toISOString();
    request.status = "discarded";
    request.resolvedAt = now;
    request.updates.push({
      id: crypto.randomUUID(),
      status: "discarded",
      note: "Retirada por quien la reportó.",
      createdAt: now,
    });
    return { ok: true };
  },

  // * Como confirm_maintenance(): quien reportó confirma o reabre; la gestión solo la cierra.
  async confirmMaintenance(requestId, answer, actor) {
    const request = findMaintenance(requestId);
    if (!request || request.status !== "resolved" || request.confirmedAt)
      return { ok: false, message: "La solicitud no está resuelta o ya se confirmó." };
    const now = new Date().toISOString();
    if (request.reporterId === actor.id) {
      if (answer.ok) {
        request.confirmedAt = now;
        request.confirmedByReporter = true;
      } else {
        request.status = "open";
        request.resolvedAt = undefined;
        request.updates.push({
          id: crypto.randomUUID(),
          status: "open",
          note: answer.note || "Quien la reportó indica que no quedó resuelto.",
          createdAt: now,
        });
      }
      return { ok: true };
    }
    if (actor.manager && answer.ok) {
      request.confirmedAt = now;
      request.confirmedByReporter = false;
      return { ok: true };
    }
    return { ok: false, message: "Solo quien la reportó confirma; la gestión solo la cierra." };
  },

  async getMaintenanceReporterEmail(requestId) {
    const reporterId = findMaintenance(requestId)?.reporterId;
    return store.people.find((person) => person.id === reporterId && person.active)?.email ?? null;
  },
};
