import type { ChangeResult, DowntimeStore } from "@/lib/store/types";
import { store } from "./state";
import { demoActor, notifyPeople } from "./helpers";

const newAccessKey = () => crypto.randomUUID().replaceAll("-", "");

/** Como current_downtime(): la en curso o, si no hay, la próxima programada. */
function currentDowntime() {
  const now = new Date();
  return store.downtimes
    .filter((item) => !item.endsAt || new Date(item.endsAt) > now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
}

/** El perfil elegido en el panel "Demo" (la persona guardada puede tener otro). */
async function demoSuperadmin(): Promise<boolean> {
  try {
    const { getSession } = await import("@/lib/session");
    return (await getSession()).resident.role === "superadmin";
  } catch {
    return false;
  }
}

const downtimeNotAllowed: ChangeResult = {
  ok: false,
  message: "Solo el super administrador maneja el modo mantención.",
};

/** Modo mantención. */
export const downtimeStore: DowntimeStore = {
  async getDowntime() {
    const current = currentDowntime();
    if (!current) return null;
    // * Sin la clave del enlace, como public_downtime().
    const { id, startsAt, endsAt, noticeDays, reason } = current;
    return { id, startsAt, endsAt, noticeDays, reason };
  },

  async getDowntimeAccessKey() {
    return (await demoSuperadmin()) ? (currentDowntime()?.accessKey ?? null) : null;
  },

  async isDowntimeKeyValid(key) {
    return currentDowntime()?.accessKey === key;
  },

  async scheduleDowntime(input) {
    if (!(await demoSuperadmin())) return downtimeNotAllowed;
    const actor = await demoActor();
    if (currentDowntime()) return { ok: false, message: "Ya hay una mantención programada o en curso." };
    if (new Date(input.startsAt) <= new Date())
      return { ok: false, message: "La mantención debe empezar más adelante." };
    const downtime = { id: crypto.randomUUID(), ...input, accessKey: newAccessKey() };
    store.downtimes.push(downtime);
    // * Como schedule_downtime(): a todos menos a los otros super administradores.
    notifyPeople(
      store.people
        .filter((person) => person.active && (person.role !== "superadmin" || person.id === actor?.id))
        .map((person) => person.id),
      {
        kind: "downtime-scheduled",
        downtimeId: downtime.id,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        reason: input.reason,
      },
    );
    return { ok: true };
  },

  async startDowntime(reason) {
    if (!(await demoSuperadmin())) return downtimeNotAllowed;
    const now = new Date();
    const current = currentDowntime();
    if (current && new Date(current.startsAt) <= now)
      return { ok: false, message: "El modo mantención ya está encendido." };
    if (current) {
      const left = current.endsAt ? new Date(current.endsAt).getTime() - now.getTime() : 0;
      current.startsAt = now.toISOString();
      current.reason = reason ?? current.reason;
      if (left < 60_000 || left > 24 * 3_600_000) current.endsAt = null;
      return { ok: true };
    }
    store.downtimes.push({
      id: crypto.randomUUID(),
      startsAt: now.toISOString(),
      endsAt: null,
      noticeDays: 0,
      reason,
      accessKey: newAccessKey(),
    });
    return { ok: true };
  },

  async endDowntime() {
    if (!(await demoSuperadmin())) return downtimeNotAllowed;
    const now = new Date();
    const current = currentDowntime();
    if (!current || new Date(current.startsAt) > now)
      return { ok: false, message: "El modo mantención no está encendido." };
    current.endsAt = now.toISOString();
    return { ok: true };
  },

  async cancelDowntime() {
    if (!(await demoSuperadmin())) return downtimeNotAllowed;
    const current = currentDowntime();
    if (!current || new Date(current.startsAt) <= new Date())
      return { ok: false, message: "No hay una mantención programada por cancelar." };
    store.downtimes = store.downtimes.filter((item) => item !== current);
    store.notifications = store.notifications.filter(
      (notification) =>
        !(
          (notification.kind === "downtime-scheduled" || notification.kind === "downtime-reminder") &&
          notification.downtimeId === current.id
        ),
    );
    return { ok: true };
  },
};
