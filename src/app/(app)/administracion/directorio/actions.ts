"use server";

import { refresh, revalidatePath } from "next/cache";
import {
  deleteDirectoryContact,
  deleteDirectoryGroup,
  deleteDirectoryLink,
  deleteDirectoryNote,
  getCommunityDirectory,
  moveDirectoryContact,
  saveBankAccount,
  saveDirectoryContact,
  saveDirectoryGroup,
  saveDirectoryLink,
  saveDirectoryNote,
  updateDirectoryContactBasics,
  updateDirectoryGroupPhone,
  updateDirectoryNoteText,
  type ChangeResult,
} from "@/lib/data";
import {
  COMMITTEE_GROUP_KEY,
  directoryAccess,
  parseBankAccount,
  parseContact,
  parseContactBasics,
  parseGroup,
  parseGroupPhone,
  parseLink,
  parseNote,
  parseNoteText,
  type DirectoryAccess,
  type Parsed,
} from "@/lib/directory";
import { getSession } from "@/lib/session";
import type { ActionResult } from "@/components/ui/action-result";
import type { DirectoryFormState } from "@/components/directory/types";
import { DIRECTORY_HREF } from "./view";

/**
 * * Directorio de Comunidad: la administración y el super administrador editan todo; el comité, si la
 * * administración encendió "El comité edita el directorio", solo lo simple. Cada acción vuelve a revisar
 * * el permiso; con Supabase, la base lo exige otra vez (RLS y funciones que revisan perfil y sección).
 */

const forbidden = { status: "error", message: "Tu perfil no puede editar el directorio." } as const;
const fullOnly = { status: "error", message: "Ese cambio lo hace la administración." } as const;

async function access(): Promise<DirectoryAccess> {
  const { resident } = await getSession();
  return directoryAccess(resident);
}

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "");
const idOrNull = (formData: FormData) => field(formData, "id") || null;

function done(result: ChangeResult, message: string): DirectoryFormState {
  if (!result.ok) return { status: "error", message: result.message };
  revalidatePath(DIRECTORY_HREF);
  revalidatePath("/comunidad");
  refresh();
  return { status: "success", message };
}

function invalid<T, F extends string>(parsed: Extract<Parsed<T, F>, { ok: false }>): DirectoryFormState {
  return { status: "error", message: parsed.message, fieldErrors: parsed.fieldErrors };
}

/** Nombre de un grupo, contacto o información útil para el mensaje (ej: "Teléfono de Conserjería guardado."). */
const committeeFromPeople = {
  status: "error",
  message: "Los integrantes del comité salen de Vecinos: su perfil y su cargo se cambian ahí.",
} as const;

async function names() {
  const directory = await getCommunityDirectory();
  return {
    group: (id: string) => directory.groups.find((g) => g.id === id),
    // * Los del comité salen de Vecinos: no son contactos del directorio que se editen aquí.
    contact: (id: string) => directory.groups.flatMap((g) => (g.fromPeople ? [] : g.contacts)).find((c) => c.id === id),
    note: (id: string) => directory.notes.find((n) => n.id === id),
    link: (id: string) => directory.links.find((l) => l.id === id),
  };
}

/** Crea o edita un grupo (`full`), o cambia solo su teléfono (`basic`). */
export async function saveGroupAction(_prev: DirectoryFormState, formData: FormData): Promise<DirectoryFormState> {
  const level = await access();
  if (!level) return forbidden;
  const id = idOrNull(formData);
  if (level === "basic") {
    if (!id) return fullOnly;
    const parsed = parseGroupPhone({ phone: field(formData, "phone") });
    if (!parsed.ok) return invalid(parsed);
    const group = (await names()).group(id);
    return done(
      await updateDirectoryGroupPhone(id, parsed.input.phone),
      `Teléfono de ${group?.title ?? "el grupo"} guardado.`,
    );
  }
  const parsed = parseGroup({
    title: field(formData, "title"),
    email: field(formData, "email"),
    phone: field(formData, "phone"),
  });
  if (!parsed.ok) return invalid(parsed);
  return done(
    await saveDirectoryGroup(id, parsed.input),
    id ? `Grupo ${parsed.input.title} guardado.` : `Grupo ${parsed.input.title} agregado.`,
  );
}

/** Borra un grupo con sus contactos. El del comité no: su correo recibe la copia de las solicitudes. */
export async function deleteGroupAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  if ((await access()) !== "full") return forbidden;
  const id = field(formData, "id");
  const group = (await names()).group(id);
  if (!group) return { status: "error", message: "El grupo ya no existe. Recarga la página." };
  if (group.key === COMMITTEE_GROUP_KEY) {
    return {
      status: "error",
      message: "El grupo del comité no se borra: su correo recibe la copia de las solicitudes.",
    };
  }
  return done(await deleteDirectoryGroup(id), `Grupo ${group.title} borrado.`);
}

/** Crea o edita un contacto (`full`), o cambia su cargo, vivienda y teléfono (`basic`). */
export async function saveContactAction(_prev: DirectoryFormState, formData: FormData): Promise<DirectoryFormState> {
  const level = await access();
  if (!level) return forbidden;
  const id = idOrNull(formData);
  const basics = {
    role: field(formData, "role"),
    unitLabel: field(formData, "unitLabel"),
    phone: field(formData, "phone"),
  };
  if (level === "basic") {
    if (!id) return fullOnly;
    const parsed = parseContactBasics(basics);
    if (!parsed.ok) return invalid(parsed);
    const contact = (await names()).contact(id);
    if (!contact) return committeeFromPeople;
    return done(
      await updateDirectoryContactBasics(id, parsed.input),
      `${contact?.name ?? "Contacto"}: datos guardados.`,
    );
  }
  const parsed = parseContact({ ...basics, name: field(formData, "name"), email: field(formData, "email") });
  if (!parsed.ok) return invalid(parsed);
  const groupId = field(formData, "groupId");
  const group = (await names()).group(groupId);
  if (!group) return { status: "error", message: "El grupo ya no existe. Recarga la página." };
  if (group.fromPeople || (id && !(await names()).contact(id))) return committeeFromPeople;
  return done(
    await saveDirectoryContact(groupId, id, parsed.input),
    id ? `${parsed.input.name}: datos guardados.` : `${parsed.input.name} agregado a ${group.title}.`,
  );
}

export async function deleteContactAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  if ((await access()) !== "full") return forbidden;
  const id = field(formData, "id");
  const contact = (await names()).contact(id);
  if (!contact) return { status: "error", message: "El contacto ya no existe. Recarga la página." };
  return done(await deleteDirectoryContact(id), `${contact.name} quitado del directorio.`);
}

/**
 * Sube o baja un contacto dentro de su grupo (también el comité, si está habilitado).
 * * Sin leer el directorio para el mensaje: la lista ya muestra el cambio y arma el aviso con el nombre.
 */
export async function moveContactAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  if (!(await access())) return forbidden;
  const id = field(formData, "id");
  const offset = Number(formData.get("offset"));
  if (offset !== -1 && offset !== 1) return { status: "error", message: "Movimiento no válido." };
  if (!(await names()).contact(id)) return committeeFromPeople;
  return done(await moveDirectoryContact(id, offset), `Contacto ${offset < 0 ? "subido" : "bajado"}.`);
}

export async function saveLinkAction(_prev: DirectoryFormState, formData: FormData): Promise<DirectoryFormState> {
  if ((await access()) !== "full") return forbidden;
  const parsed = parseLink({
    label: field(formData, "label"),
    url: field(formData, "url"),
    description: field(formData, "description"),
  });
  if (!parsed.ok) return invalid(parsed);
  const id = idOrNull(formData);
  return done(
    await saveDirectoryLink(id, parsed.input),
    id ? `Enlace ${parsed.input.label} guardado.` : `Enlace ${parsed.input.label} agregado.`,
  );
}

export async function deleteLinkAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  if ((await access()) !== "full") return forbidden;
  const id = field(formData, "id");
  const link = (await names()).link(id);
  if (!link) return { status: "error", message: "El enlace ya no existe. Recarga la página." };
  return done(await deleteDirectoryLink(id), `Enlace ${link.label} borrado.`);
}

/** Crea o edita una información útil (`full`), o cambia solo su texto (`basic`). */
export async function saveNoteAction(_prev: DirectoryFormState, formData: FormData): Promise<DirectoryFormState> {
  const level = await access();
  if (!level) return forbidden;
  const id = idOrNull(formData);
  if (level === "basic") {
    if (!id) return fullOnly;
    const parsed = parseNoteText({ text: field(formData, "text") });
    if (!parsed.ok) return invalid(parsed);
    const note = (await names()).note(id);
    return done(
      await updateDirectoryNoteText(id, parsed.input.text),
      `${note?.title ?? "Información"}: texto guardado.`,
    );
  }
  const parsed = parseNote({ title: field(formData, "title"), text: field(formData, "text") });
  if (!parsed.ok) return invalid(parsed);
  return done(
    await saveDirectoryNote(id, parsed.input),
    id ? `${parsed.input.title}: guardado.` : `${parsed.input.title}: agregado.`,
  );
}

export async function deleteNoteAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  if ((await access()) !== "full") return forbidden;
  const id = field(formData, "id");
  const note = (await names()).note(id);
  if (!note) return { status: "error", message: "La información ya no existe. Recarga la página." };
  return done(await deleteDirectoryNote(id), `${note.title}: borrado.`);
}

/** Cuenta para transferir: solo la administración y el super administrador. */
export async function saveBankAccountAction(
  _prev: DirectoryFormState,
  formData: FormData,
): Promise<DirectoryFormState> {
  if ((await access()) !== "full") return forbidden;
  const parsed = parseBankAccount({
    holder: field(formData, "holder"),
    taxId: field(formData, "taxId"),
    bank: field(formData, "bank"),
    accountType: field(formData, "accountType"),
    accountNumber: field(formData, "accountNumber"),
  });
  if (!parsed.ok) return invalid(parsed);
  return done(
    await saveBankAccount(parsed.input),
    `Cuenta guardada: ${parsed.input.bank} N° ${parsed.input.accountNumber}.`,
  );
}
