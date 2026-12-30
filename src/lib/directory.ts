import { z } from "zod";
import { normalizePhone } from "@/lib/contact";
import { optionalEmailSchema, REQUIRED_MESSAGE, requiredText, rutSchema } from "@/lib/form-schemas";
import { can, committeeCan, type Actor } from "@/lib/roles";
import { formatRut } from "@/lib/rut";
import type {
  BankAccount,
  CommunityDirectory,
  CommunityLinkInput,
  CommunityNoteInput,
  ContactBasicsInput,
  ContactGroupInput,
  ContactInput,
} from "@/types/content";

/**
 * Reglas del directorio de Comunidad (Administración → Directorio). Mismos límites que las tablas
 * `directory_*` de la base, que los vuelve a exigir.
 */

/** Clave del grupo del comité: su correo recibe la copia de las solicitudes. */
export const COMMITTEE_GROUP_KEY = "committee";
const ADMINISTRATION_GROUP_KEY = "administration";
const BOOTH_GROUP_KEY = "concierge";

/**
 * Qué puede editar cada perfil: la administración y el super administrador todo (`full`); el comité, si
 * la administración encendió "El comité edita el directorio", solo lo simple (`basic`: teléfonos, cargo
 * y vivienda de los contactos, su orden y el texto de la información útil).
 */
export type DirectoryAccess = "full" | "basic" | null;

export function directoryAccess(actor: Actor): DirectoryAccess {
  if (can(actor, "directory:manage")) return "full";
  if (committeeCan(actor, "communityCommitteeEdits")) return "basic";
  return null;
}

/** Correo del grupo del comité, o null si no hay grupo o no tiene correo. */
export function committeeEmail(directory: CommunityDirectory): string | null {
  return directory.groups.find((group) => group.key === COMMITTEE_GROUP_KEY)?.email ?? null;
}

/** Correo público de la administración: el del grupo o el de su primer contacto que tenga uno. */
export function administrationEmail(directory: CommunityDirectory): string | null {
  const group = directory.groups.find((item) => item.key === ADMINISTRATION_GROUP_KEY);
  return group?.email ?? group?.contacts.find((contact) => contact.email)?.email ?? null;
}

/** Teléfono de la caseta: el del grupo o el de su primer contacto que tenga uno. */
export function boothPhone(directory: CommunityDirectory): string | null {
  const group = directory.groups.find((item) => item.key === BOOTH_GROUP_KEY);
  return group?.phone ?? group?.contacts.find((contact) => contact.phone)?.phone ?? null;
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Como máximo ${max} caracteres.`)
    .transform((value) => value || undefined);

/** Teléfono opcional (celular o fijo de 9 dígitos), como "9 1234 5678". */
const optionalPhoneSchema = z.string().transform((value, ctx) => {
  if (!value.trim()) return undefined;
  const phone = normalizePhone(value);
  if (!phone) {
    ctx.addIssue({ code: "custom", message: "Escribe un teléfono de 9 dígitos (ej: 9 1234 5678)." });
    return z.NEVER;
  }
  return phone;
});

const basicsShape = {
  role: optionalText(60),
  unitLabel: optionalText(60),
  phone: optionalPhoneSchema,
};

const contactSchema = z.object({
  name: requiredText("nombre", 120),
  ...basicsShape,
  email: optionalEmailSchema,
});

const contactBasicsSchema = z.object(basicsShape);

const groupSchema = z.object({
  title: requiredText("nombre del grupo", 60),
  email: optionalEmailSchema,
  phone: optionalPhoneSchema,
});

const linkSchema = z.object({
  label: requiredText("nombre del enlace", 120),
  url: z
    .string()
    .trim()
    .max(500, "Como máximo 500 caracteres.")
    .refine((value) => /^https:\/\/[^\s/]+\.[^\s]+$/.test(value), "Escribe un enlace que empiece con https://."),
  description: optionalText(200),
});

const noteTextSchema = z.string().trim().min(1, REQUIRED_MESSAGE).max(2000, "Como máximo 2000 caracteres.");

const noteSchema = z.object({
  title: requiredText("título", 120),
  text: noteTextSchema,
});

const bankAccountSchema = z.object({
  holder: requiredText("titular", 120),
  taxId: rutSchema.transform(formatRut),
  bank: requiredText("banco", 60),
  accountType: requiredText("tipo de cuenta", 60),
  accountNumber: requiredText("número de cuenta", 40),
});

export type FieldErrors<Field extends string> = Partial<Record<Field, string>>;

export type Parsed<T, Field extends string> =
  { ok: true; input: T } | { ok: false; message: string; fieldErrors: FieldErrors<Field> };

/** Valida con el esquema y devuelve el primer error de cada campo, para marcarlo en rojo. */
function parseWith<T, Field extends string>(schema: z.ZodType<T>, fields: Record<Field, string>): Parsed<T, Field> {
  const parsed = schema.safeParse(fields);
  if (parsed.success) return { ok: true, input: parsed.data };
  const fieldErrors: FieldErrors<Field> = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as Field | undefined;
    if (field && !fieldErrors[field]) fieldErrors[field] = issue.message;
  }
  return { ok: false, message: Object.values<string | undefined>(fieldErrors)[0] ?? "Revisa los datos.", fieldErrors };
}

export type ContactFields = Record<"name" | "role" | "unitLabel" | "phone" | "email", string>;
export type ContactBasicsFields = Record<"role" | "unitLabel" | "phone", string>;
export type GroupFields = Record<"title" | "email" | "phone", string>;
export type LinkFields = Record<"label" | "url" | "description", string>;
export type NoteFields = Record<"title" | "text", string>;
export type BankAccountFields = Record<keyof BankAccount, string>;

export const parseContact = (fields: ContactFields) =>
  parseWith<ContactInput, keyof ContactFields>(contactSchema, fields);

export const parseContactBasics = (fields: ContactBasicsFields) =>
  parseWith<ContactBasicsInput, keyof ContactBasicsFields>(contactBasicsSchema, fields);

export const parseGroup = (fields: GroupFields) => parseWith<ContactGroupInput, keyof GroupFields>(groupSchema, fields);

export const parseGroupPhone = (fields: Pick<GroupFields, "phone">) =>
  parseWith<Pick<ContactGroupInput, "phone">, "phone">(z.object({ phone: optionalPhoneSchema }), fields);

export const parseLink = (fields: LinkFields) => parseWith<CommunityLinkInput, keyof LinkFields>(linkSchema, fields);

export const parseNote = (fields: NoteFields) => parseWith<CommunityNoteInput, keyof NoteFields>(noteSchema, fields);

export const parseNoteText = (fields: Pick<NoteFields, "text">) =>
  parseWith<Pick<CommunityNoteInput, "text">, "text">(z.object({ text: noteTextSchema }), fields);

export const parseBankAccount = (fields: BankAccountFields) =>
  parseWith<BankAccount, keyof BankAccountFields>(bankAccountSchema, fields);
