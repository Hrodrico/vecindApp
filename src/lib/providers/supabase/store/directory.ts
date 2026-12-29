import { createSupabaseClient } from "../server";
import { changeError, fail } from "../errors";
import type { DirectoryStore } from "@/lib/store/types";
import { communityId, toCommitteeForm } from "./shared";
import { peopleStore } from "./people";

/** Directorio de la comunidad y comité. */
export const directoryStore: DirectoryStore = {
  async getCommunityDirectory() {
    const supabase = await createSupabaseClient();
    const [groups, contacts, account, links, notes] = await Promise.all([
      supabase
        .from("directory_groups")
        .select("id, key, title, email, phone")
        .eq("community_id", communityId)
        .order("sort_order"),
      supabase
        .from("directory_contacts")
        .select("id, group_id, name, role_title, unit_label, phone, email")
        .eq("community_id", communityId)
        .order("sort_order"),
      supabase
        .from("directory_bank_accounts")
        .select("holder, tax_id, bank, account_type, account_number")
        .eq("community_id", communityId)
        .maybeSingle(),
      supabase
        .from("directory_links")
        .select("id, label, url, description")
        .eq("community_id", communityId)
        .order("sort_order"),
      supabase.from("directory_notes").select("id, title, body").eq("community_id", communityId).order("sort_order"),
    ]);
    const error = groups.error ?? contacts.error ?? account.error ?? links.error ?? notes.error;
    if (error) fail("leer el directorio", error);
    return {
      groups: (groups.data ?? []).map((group) => ({
        id: group.id,
        key: group.key ?? undefined,
        title: group.title,
        email: group.email ?? undefined,
        phone: group.phone ?? undefined,
        contacts: (contacts.data ?? [])
          .filter((contact) => contact.group_id === group.id)
          .map((contact) => ({
            id: contact.id,
            name: contact.name,
            role: contact.role_title ?? undefined,
            unitLabel: contact.unit_label ?? undefined,
            phone: contact.phone ?? undefined,
            email: contact.email ?? undefined,
          })),
      })),
      bankAccount: account.data
        ? {
            holder: account.data.holder,
            taxId: account.data.tax_id,
            bank: account.data.bank,
            accountType: account.data.account_type,
            accountNumber: account.data.account_number,
          }
        : undefined,
      links: (links.data ?? []).map((link) => ({
        id: link.id,
        label: link.label,
        url: link.url,
        description: link.description ?? undefined,
      })),
      notes: (notes.data ?? []).map((note) => ({ id: note.id, title: note.title, text: note.body })),
    };
  },

  async saveDirectoryGroup(id, input) {
    const supabase = await createSupabaseClient();
    const row = { title: input.title, email: input.email ?? null, phone: input.phone ?? null };
    const { error } =
      id === null
        ? await supabase.from("directory_groups").insert({ ...row, community_id: communityId, sort_order: 1000 })
        : await supabase.from("directory_groups").update(row).eq("id", id);
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async deleteDirectoryGroup(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("directory_groups").delete().eq("id", id);
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async saveDirectoryContact(groupId, id, input) {
    const supabase = await createSupabaseClient();
    const row = {
      name: input.name,
      role_title: input.role ?? null,
      unit_label: input.unitLabel ?? null,
      phone: input.phone ?? null,
      email: input.email ?? null,
    };
    const { error } =
      id === null
        ? await supabase
            .from("directory_contacts")
            .insert({ ...row, community_id: communityId, group_id: groupId, sort_order: 1000 })
        : await supabase.from("directory_contacts").update(row).eq("id", id);
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async deleteDirectoryContact(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("directory_contacts").delete().eq("id", id);
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async saveDirectoryLink(id, input) {
    const supabase = await createSupabaseClient();
    const row = { label: input.label, url: input.url, description: input.description ?? null };
    const { error } =
      id === null
        ? await supabase.from("directory_links").insert({ ...row, community_id: communityId, sort_order: 1000 })
        : await supabase.from("directory_links").update(row).eq("id", id);
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async deleteDirectoryLink(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("directory_links").delete().eq("id", id);
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async saveDirectoryNote(id, input) {
    const supabase = await createSupabaseClient();
    const row = { title: input.title, body: input.text };
    const { error } =
      id === null
        ? await supabase.from("directory_notes").insert({ ...row, community_id: communityId, sort_order: 1000 })
        : await supabase.from("directory_notes").update(row).eq("id", id);
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async deleteDirectoryNote(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("directory_notes").delete().eq("id", id);
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async saveBankAccount(input) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("directory_bank_accounts").upsert({
      community_id: communityId,
      holder: input.holder,
      tax_id: input.taxId,
      bank: input.bank,
      account_type: input.accountType,
      account_number: input.accountNumber,
    });
    return error ? changeError("cambiar la cuenta bancaria", error) : { ok: true };
  },

  async updateDirectoryGroupPhone(id, phone) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("update_directory_group_phone", { p_id: id, p_phone: phone ?? "" });
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async updateDirectoryContactBasics(id, input) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("update_directory_contact_basics", {
      p_id: id,
      p_role_title: input.role ?? "",
      p_unit_label: input.unitLabel ?? "",
      p_phone: input.phone ?? "",
    });
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async moveDirectoryContact(id, offset) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("move_directory_contact", { p_id: id, p_offset: offset });
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  async updateDirectoryNoteText(id, text) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("update_directory_note_text", { p_id: id, p_body: text });
    return error ? changeError("editar el directorio", error) : { ok: true };
  },

  // * Solo para el modo demo: la sesión con Supabase lo lee en getCurrentMember().
  async isCommitteeResponsible(personId) {
    return (await peopleStore.getPeople()).some((person) => person.id === personId && person.committeeResponsible);
  },

  async setCommitteeResponsible(personId, responsible) {
    const supabase = await createSupabaseClient();
    // * Con RLS, sin permiso no falla: simplemente no cambia ninguna fila.
    const { data, error } = await supabase
      .from("people")
      .update({ committee_responsible: responsible })
      .eq("id", personId)
      .eq("role", "committee")
      .select("id");
    if (error) fail("cambiar los responsables del comité", error);
    return data.length ? { ok: true } : { ok: false, message: "Esa persona no es del comité." };
  },

  async setCommitteePosition(personId, position) {
    const supabase = await createSupabaseClient();
    // * Con RLS, sin permiso no falla: simplemente no cambia ninguna fila.
    const { data, error } = await supabase
      .from("people")
      .update({ committee_position: position })
      .eq("id", personId)
      .eq("role", "committee")
      .select("id");
    if (error) return changeError("guardar el cargo", error);
    return data.length ? { ok: true } : { ok: false, message: "Esa persona no es del comité." };
  },

  async getCommitteeMembers() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("committee_directory");
    if (error) fail("leer el comité", error);
    return (data ?? []).map((member) => ({
      personId: member.person_id,
      name: member.name,
      position: member.committee_position ?? undefined,
      form: toCommitteeForm(member.committee_form),
      unitLabel: member.unit_label ?? undefined,
      phone: member.phone ?? undefined,
    }));
  },

  async setCommitteeEmail(email) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_committee_email", { p_email: email ?? "" });
    return error ? changeError("guardar el correo del comité", error) : { ok: true };
  },
};
