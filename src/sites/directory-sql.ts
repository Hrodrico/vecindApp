import type { DirectoryFile } from "@/types/content";
import { optional, quote } from "./sql.ts";

// * Igual que COMMITTEE_GROUP_KEY de lib/directory.ts: este archivo no puede importar con el alias `@/`.
const COMMITTEE_KEY = "committee";

/**
 * SQL que reemplaza el directorio de un condominio en la base. Lo usan el seed (directorio ficticio
 * de `demo.ts`) y `npm run db:directory` (el real de `private/<id>/directory.json`, para el remoto).
 *
 * * Borra antes lo que haya: se puede volver a correr cuando cambie el archivo. El `id` de cada grupo
 * * queda como su clave (ej: "committee", el grupo que recibe la copia de las solicitudes).
 * ! Pisa lo editado desde la app (Administración → Directorio): actualiza antes el .json.
 * ! Los integrantes del comité no se cargan: salen de Vecinos (perfil Comité) y la base rechaza escribirlos.
 * ! Solo importa: no lee archivos ni usa alias (`@/`) en tiempo de ejecución, porque el script lo
 * ! corre Node directamente.
 */
export function buildDirectorySql(communityId: string, directory: DirectoryFile): string {
  const c = quote(communityId);
  const groups = directory.groups.map((group, index) => {
    const contacts = (group.id === COMMITTEE_KEY ? [] : group.contacts).map(
      (contact, order) =>
        `    (${c}, g, ${quote(contact.name)}, ${optional(contact.role)}, ${optional(contact.unitLabel)}, ${optional(contact.phone)}, ${optional(contact.email)}, ${order})`,
    );
    return [
      `  insert into public.directory_groups (community_id, key, title, email, phone, sort_order)`,
      `    values (${c}, ${quote(group.id)}, ${quote(group.title)}, ${optional(group.email)}, ${optional(group.phone)}, ${index})`,
      "    returning id into g;",
      ...(contacts.length
        ? [
            "  insert into public.directory_contacts (community_id, group_id, name, role_title, unit_label, phone, email, sort_order) values",
            `${contacts.join(",\n")};`,
          ]
        : []),
    ].join("\n");
  });
  const account = directory.bankAccount;
  const links = directory.links.map(
    (link, index) => `  (${c}, ${quote(link.label)}, ${quote(link.url)}, ${optional(link.description)}, ${index})`,
  );
  const notes = directory.notes.map((note, index) => `  (${c}, ${quote(note.title)}, ${quote(note.text)}, ${index})`);

  return [
    `-- * Directorio de ${communityId}`,
    ...["directory_groups", "directory_bank_accounts", "directory_links", "directory_notes"].map(
      (table) => `delete from public.${table} where community_id = ${c};`,
    ),
    ...(groups.length
      ? ["do $directory$", "declare", "  g uuid;", "begin", groups.join("\n"), "end;", "$directory$;"]
      : []),
    ...(account
      ? [
          "insert into public.directory_bank_accounts (community_id, holder, tax_id, bank, account_type, account_number) values",
          `  (${c}, ${quote(account.holder)}, ${quote(account.taxId)}, ${quote(account.bank)}, ${quote(account.accountType)}, ${quote(account.accountNumber)});`,
        ]
      : []),
    ...(links.length
      ? [
          "insert into public.directory_links (community_id, label, url, description, sort_order) values",
          `${links.join(",\n")};`,
        ]
      : []),
    ...(notes.length
      ? ["insert into public.directory_notes (community_id, title, body, sort_order) values", `${notes.join(",\n")};`]
      : []),
  ].join("\n");
}
