import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { activeSiteId } from "@/sites";
import type { CommunityDirectory, DirectoryFile } from "@/types/content";
import { COMMITTEE_GROUP_KEY } from "@/lib/directory";
import { shortName } from "@/lib/wall";
import type { ChangeResult, DirectoryStore } from "@/lib/store/types";
import { demo } from "./demo-data";
import { store } from "./state";
import { notifyPeople } from "./helpers";

/** Quien ya no es responsable del comité no conserva el aviso. */
export function dropCommitteeNotice(personId: string) {
  store.notifications = store.notifications.filter(
    (notification) => !(notification.kind === "committee-responsible" && notification.personId === personId),
  );
}

const missing: ChangeResult = { ok: false, message: "Ya no existe. Recarga la página." };

/**
 * ! El directorio real (nombres, teléfonos, cuenta bancaria) no se versiona: para verlo en
 * ! desarrollo se lee de `private/<SITE_ID>/directory.json` (ignorado por git) si existe; si no
 * ! (CI, la demo publicada) o con `DEMO_FICTITIOUS_DIRECTORY=true` (los E2E, que esperan el ficticio
 * ! también en un equipo con el archivo), el ficticio de `demo.ts`. Se copia una vez para poder
 * ! editarlo, y como en la base, el `id` de cada grupo del archivo pasa a ser su clave y cada
 * ! contacto recibe un id.
 */
async function loadDirectory(): Promise<CommunityDirectory> {
  if (store.directory) return store.directory;
  let file: DirectoryFile = demo.directory;
  if (process.env.DEMO_FICTITIOUS_DIRECTORY !== "true") {
    try {
      file = JSON.parse(
        await readFile(join(process.cwd(), "private", activeSiteId, "directory.json"), "utf8"),
      ) as DirectoryFile;
    } catch {
      // * Sin archivo privado: el directorio ficticio.
    }
  }
  store.directory = {
    ...structuredClone(file),
    groups: file.groups.map((group) => ({
      ...structuredClone(group),
      key: group.id,
      contacts: group.contacts.map((contact) => ({ id: crypto.randomUUID(), ...contact })),
    })),
  };
  return store.directory;
}

/** Directorio de la comunidad y comité. */
export const directoryStore: DirectoryStore = {
  /** Copia para que quien lee no cambie el almacenamiento sin querer. */
  async getCommunityDirectory() {
    return structuredClone(await loadDirectory());
  },

  async saveDirectoryGroup(id, input) {
    const directory = await loadDirectory();
    if (id === null) {
      directory.groups.push({ id: crypto.randomUUID(), ...input, contacts: [] });
      return { ok: true };
    }
    const group = directory.groups.find((g) => g.id === id);
    if (!group) return missing;
    Object.assign(group, { title: input.title, email: input.email, phone: input.phone });
    return { ok: true };
  },

  async deleteDirectoryGroup(id) {
    const directory = await loadDirectory();
    directory.groups = directory.groups.filter((g) => g.id !== id);
    return { ok: true };
  },

  async saveDirectoryContact(groupId, id, input) {
    const group = (await loadDirectory()).groups.find((g) => g.id === groupId);
    if (!group) return missing;
    // * Como reject_committee_contacts() en la base: los integrantes del comité salen de Vecinos.
    if (group.key === COMMITTEE_GROUP_KEY)
      return { ok: false, message: "Los integrantes del comité salen de Vecinos: asígnales el perfil Comité." };
    if (id === null) {
      group.contacts.push({ id: crypto.randomUUID(), ...input });
      return { ok: true };
    }
    const index = group.contacts.findIndex((c) => c.id === id);
    if (index < 0) return missing;
    group.contacts[index] = { id, ...input };
    return { ok: true };
  },

  async deleteDirectoryContact(id) {
    for (const group of (await loadDirectory()).groups) group.contacts = group.contacts.filter((c) => c.id !== id);
    return { ok: true };
  },

  async saveDirectoryLink(id, input) {
    const directory = await loadDirectory();
    if (id === null) {
      directory.links.push({ id: crypto.randomUUID(), ...input });
      return { ok: true };
    }
    const index = directory.links.findIndex((l) => l.id === id);
    if (index < 0) return missing;
    directory.links[index] = { id, ...input };
    return { ok: true };
  },

  async deleteDirectoryLink(id) {
    const directory = await loadDirectory();
    directory.links = directory.links.filter((l) => l.id !== id);
    return { ok: true };
  },

  async saveDirectoryNote(id, input) {
    const directory = await loadDirectory();
    if (id === null) {
      directory.notes.push({ id: crypto.randomUUID(), ...input });
      return { ok: true };
    }
    const index = directory.notes.findIndex((n) => n.id === id);
    if (index < 0) return missing;
    directory.notes[index] = { id, ...input };
    return { ok: true };
  },

  async deleteDirectoryNote(id) {
    const directory = await loadDirectory();
    directory.notes = directory.notes.filter((n) => n.id !== id);
    return { ok: true };
  },

  async saveBankAccount(input) {
    (await loadDirectory()).bankAccount = { ...input };
    return { ok: true };
  },

  async updateDirectoryGroupPhone(id, phone) {
    const group = (await loadDirectory()).groups.find((g) => g.id === id);
    if (!group) return missing;
    group.phone = phone;
    return { ok: true };
  },

  async updateDirectoryContactBasics(id, input) {
    const contact = (await loadDirectory()).groups.flatMap((g) => g.contacts).find((c) => c.id === id);
    if (!contact) return missing;
    Object.assign(contact, { role: input.role, unitLabel: input.unitLabel, phone: input.phone });
    return { ok: true };
  },

  async moveDirectoryContact(id, offset) {
    const group = (await loadDirectory()).groups.find((g) => g.contacts.some((c) => c.id === id));
    if (!group) return missing;
    const from = group.contacts.findIndex((c) => c.id === id);
    const to = from + offset;
    if (to < 0 || to >= group.contacts.length) return { ok: true };
    [group.contacts[from], group.contacts[to]] = [group.contacts[to], group.contacts[from]];
    return { ok: true };
  },

  async updateDirectoryNoteText(id, text) {
    const note = (await loadDirectory()).notes.find((n) => n.id === id);
    if (!note) return missing;
    note.text = text;
    return { ok: true };
  },

  // * El panel "Demo" da el perfil del comité a cualquier vecino: vale como responsable, salvo un integrante de
  // * verdad al que la administración se lo quitó.
  async isCommitteeResponsible(personId) {
    const person = store.people.find((p) => p.id === personId);
    return person?.role === "committee" ? Boolean(person.committeeResponsible) : true;
  },

  async setCommitteePosition(personId, position) {
    const person = store.people.find((p) => p.id === personId && p.role === "committee");
    if (!person) return { ok: false, message: "Esa persona no es del comité." };
    person.committeePosition = position ?? undefined;
    return { ok: true };
  },

  // * Como committee_directory() en la base: nombre corto, sin los bloqueados y el celular solo si lo permitió.
  async getCommitteeMembers() {
    return store.people
      .filter((p) => p.role === "committee" && p.active && !store.blocked.includes(p.id))
      .toSorted((a, b) => a.name.localeCompare(b.name, "es"))
      .map((p) => ({
        personId: p.id,
        name: shortName(p.name),
        position: p.committeePosition,
        form: p.committeeForm,
        unitLabel:
          p.memberships
            .flatMap((m) => store.units.find((unit) => unit.id === m.unitId)?.label ?? [])
            .toSorted()
            .join(", ") || undefined,
        phone: p.directoryPhone ? p.phone : undefined,
      }));
  },

  async setCommitteeResponsible(personId, responsible) {
    const person = store.people.find((p) => p.id === personId && p.role === "committee");
    if (!person) return { ok: false, message: "Esa persona no es del comité." };
    // * Como notify_committee_responsible() en la base.
    if (responsible && !person.committeeResponsible) notifyPeople([person.id], { kind: "committee-responsible" });
    if (!responsible) dropCommitteeNotice(person.id);
    person.committeeResponsible = responsible;
    return { ok: true };
  },

  async setCommitteeEmail(email) {
    const directory = await loadDirectory();
    const group = directory.groups.find((g) => g.key === COMMITTEE_GROUP_KEY);
    if (group) group.email = email ?? undefined;
    else if (email)
      directory.groups.unshift({
        id: crypto.randomUUID(),
        key: COMMITTEE_GROUP_KEY,
        title: "Comité",
        email,
        contacts: [],
      });
    return { ok: true };
  },
};
