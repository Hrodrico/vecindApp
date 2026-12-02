import type { CommunityDirectory } from "@/types/content";

/**
 * SQL que reemplaza el directorio de un condominio en la base. Lo usan el seed (directorio ficticio
 * de `demo.ts`) y `npm run db:directory` (el real de `private/<id>/directory.json`, para el remoto).
 *
 * * Borra antes lo que haya: se puede volver a correr cuando cambie el archivo.
 * ! Solo importa: no lee archivos ni usa alias (`@/`) en tiempo de ejecución, porque el script lo
 * ! corre Node directamente.
 */
export function buildDirectorySql(communityId: string, directory: CommunityDirectory): string {
  const c = quote(communityId);
  const groups = directory.groups.map((group, index) => {
    const contacts = group.contacts.map(
      (contact, order) =>
        `    (${c}, g, ${quote(contact.name)}, ${optional(contact.role)}, ${optional(contact.unitLabel)}, ${optional(contact.phone)}, ${optional(contact.email)}, ${order})`,
    );
    return [
      `  insert into public.directory_groups (community_id, title, email, phone, sort_order)`,
      `    values (${c}, ${quote(group.title)}, ${optional(group.email)}, ${optional(group.phone)}, ${index})`,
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
      ? ["insert into public.directory_links (community_id, label, url, description, sort_order) values", `${links.join(",\n")};`]
      : []),
    ...(notes.length
      ? ["insert into public.directory_notes (community_id, title, body, sort_order) values", `${notes.join(",\n")};`]
      : []),
  ].join("\n");
}

export function quote(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function optional(value: string | undefined): string {
  return value ? quote(value) : "null";
}
