import { createSupabaseClient } from "../server";
import { changeError, fail } from "../errors";
import type { Person, PersonInput, Resident, Unit, Vehicle } from "@/types/content";
import type { PeopleStore } from "@/lib/store/types";
import { config, communityId, toCommitteeForm, notAllowed } from "./shared";
import { frequentError } from "./visitors";

const byLabel = (a: Unit, b: Unit) => a.label.localeCompare(b.label, config.locale, { numeric: true });

function personRow(input: PersonInput) {
  return {
    full_name: input.name,
    email: input.email ?? null,
    phone: input.phone ?? null,
    rut: input.rut ?? null,
    foreign_id: input.foreignId ?? null,
    role: input.role,
  };
}

/** Viviendas, personas, sus vínculos y sus patentes. */
export const peopleStore: PeopleStore = {
  async getUnits() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("units")
      .select("id, label, exterior, rented")
      .eq("community_id", communityId);
    if (error) fail("leer las viviendas", error);
    return data.toSorted(byLabel);
  },

  async getUnit(id) {
    const supabase = await createSupabaseClient();
    // * Un id que no es uuid (cookie vieja o manipulada) da error: se trata como "no existe".
    const { data } = await supabase.from("units").select("id, label, exterior, rented").eq("id", id).maybeSingle();
    return data ?? undefined;
  },

  async setUnitExterior(unitId, exterior) {
    const supabase = await createSupabaseClient();
    // * RLS ("administración gestiona viviendas"): a otro perfil no le actualiza ninguna fila.
    const { data, error } = await supabase.from("units").update({ exterior }).eq("id", unitId).select("id");
    if (error) return changeError("cambiar la ubicación de la vivienda", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async setUnitRented(unitId, rented) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_unit_rented", { p_unit_id: unitId, p_rented: rented });
    return error ? changeError("cambiar el arriendo de la vivienda", error) : { ok: true };
  },

  async getResidents() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("people")
      .select("id, full_name, email, role, unit_members(unit_id)")
      .eq("community_id", communityId);
    if (error) fail("leer los residentes", error);
    return data.map((person): Resident => ({
      id: person.id,
      name: person.full_name,
      email: person.email ?? "",
      unitId: person.unit_members[0]?.unit_id,
      role: person.role,
    }));
  },

  async getPeople() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("people")
      .select(
        "id, full_name, email, phone, rut, foreign_id, role, active, committee_responsible, committee_position, committee_form, directory_phone, unit_members(unit_id, relation, living_since)",
      )
      .eq("community_id", communityId);
    if (error) fail("leer las personas", error);
    return data.map((person): Person => ({
      id: person.id,
      name: person.full_name,
      email: person.email ?? undefined,
      phone: person.phone ?? undefined,
      rut: person.rut ?? undefined,
      foreignId: person.foreign_id ?? undefined,
      role: person.role,
      active: person.active,
      committeeResponsible: person.committee_responsible,
      committeePosition: person.committee_position ?? undefined,
      committeeForm: toCommitteeForm(person.committee_form),
      directoryPhone: person.directory_phone,
      memberships: person.unit_members.map((m) => ({
        unitId: m.unit_id,
        relation: m.relation,
        livingSince: m.living_since ?? undefined,
      })),
    }));
  },

  async getVehicles(options) {
    const supabase = await createSupabaseClient();
    let query = supabase.from("vehicles").select("id, unit_id, plate").eq("community_id", communityId);
    if (options?.unitId) query = query.eq("unit_id", options.unitId);
    const { data, error } = await query;
    if (error) fail("leer las patentes", error);
    return data.map((vehicle): Vehicle => ({ id: vehicle.id, unitId: vehicle.unit_id, plate: vehicle.plate }));
  },

  async createPerson(input, membership) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("people")
      .insert({ community_id: communityId, ...personRow(input) })
      .select("id")
      .single();
    if (error) return changeError("agregar a la persona", error);
    if (!membership) return { ok: true, id: data.id };
    const linked = await peopleStore.setMembership(data.id, membership);
    if (!linked.ok) {
      // * Sin vivienda quedaría suelta: se deshace para que se pueda reintentar.
      await supabase.from("people").delete().eq("id", data.id);
      return linked;
    }
    return { ok: true, id: data.id };
  },

  async updatePerson(personId, input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("people").update(personRow(input)).eq("id", personId).select("id");
    if (error) return changeError("guardar los datos", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async getOwnPhone(personId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("people").select("phone").eq("id", personId).maybeSingle();
    if (error) fail("leer tu celular", error);
    return data?.phone ?? undefined;
  },

  async updateOwnPhone(_personId, phone) {
    // * La base cambia solo el celular de quien llama (la persona no puede editar su fila).
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("update_own_phone", { p_phone: phone });
    return error ? changeError("guardar tu celular", error) : { ok: true };
  },

  async getOwnDirectorySettings(personId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("people")
      .select("directory_phone, committee_position, committee_form")
      .eq("id", personId)
      .maybeSingle();
    if (error) fail("leer cómo sales en el directorio", error);
    return {
      showPhone: Boolean(data?.directory_phone),
      position: data?.committee_position ?? undefined,
      form: toCommitteeForm(data?.committee_form),
    };
  },

  async setOwnCommitteeForm(_personId, form) {
    // * Como set_own_directory_phone(): la base cambia solo la fila de quien llama.
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_own_committee_form", { p_form: form ?? "" });
    return error ? changeError("guardar cómo apareces en el directorio", error) : { ok: true };
  },

  async setOwnDirectoryPhone(_personId, visible) {
    // * Como update_own_phone(): la base cambia solo la fila de quien llama.
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_own_directory_phone", { p_visible: visible });
    return error ? changeError("guardar tu celular en el directorio", error) : { ok: true };
  },

  async setPersonActive(personId, active) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("people").update({ active }).eq("id", personId).select("id");
    if (error) return changeError(active ? "reactivar a la persona" : "dar de baja a la persona", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async getBlockedPeople() {
    const supabase = await createSupabaseClient();
    // * RLS: solo el super administrador lee la tabla; al resto le llega vacía.
    const { data, error } = await supabase.from("blocked_people").select("person_id").eq("community_id", communityId);
    if (error) fail("leer las personas bloqueadas", error);
    return data.map((row) => row.person_id);
  },

  async isBlocked() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("current_person_blocked");
    if (error) fail("revisar si tu cuenta está bloqueada", error);
    return data;
  },

  async setPersonBlocked(personId, blocked) {
    const supabase = await createSupabaseClient();
    if (blocked) {
      const { error } = await supabase
        .from("blocked_people")
        .insert({ community_id: communityId, person_id: personId });
      // * Ya estaba bloqueada (dos toques o dos pestañas): el resultado es el mismo.
      if (error?.code === "23505") return { ok: true };
      return error ? changeError("bloquear a la persona", error) : { ok: true };
    }
    const { data, error } = await supabase.from("blocked_people").delete().eq("person_id", personId).select("id");
    if (error) return changeError("desbloquear a la persona", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async setMembership(personId, membership) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("unit_members").upsert({
      community_id: communityId,
      person_id: personId,
      unit_id: membership.unitId,
      relation: membership.relation,
    });
    return error ? changeError("guardar la vivienda", error) : { ok: true };
  },

  async removeMembership(personId, unitId, { vehicleIds, petIds }) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("leave_unit", {
      p_person_id: personId,
      p_unit_id: unitId,
      p_vehicle_ids: vehicleIds,
      p_pet_ids: petIds,
    });
    return error ? changeError("quitar a la persona de la vivienda", error) : { ok: true };
  },

  async retirePerson(personId, unitId, { vehicleIds, petIds }) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("retire_person", {
      p_person_id: personId,
      p_unit_id: unitId,
      p_vehicle_ids: vehicleIds,
      p_pet_ids: petIds,
    });
    return error ? changeError("dar de baja a la persona", error) : { ok: true };
  },

  async movePerson(personId, move) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("move_person", {
      p_person_id: personId,
      p_from_unit: move.fromUnitId,
      p_to_unit: move.toUnitId,
      p_relation: move.relation,
      p_vehicle_ids: move.vehicleIds,
      p_pet_ids: move.petIds,
    });
    return error ? frequentError("cambiar de vivienda", error) : { ok: true };
  },

  async getLastSignIns() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("people_last_sign_in");
    if (error) fail("leer los últimos ingresos", error);
    return Object.fromEntries(
      (data ?? []).flatMap((row) => (row.last_sign_in_at ? [[row.person_id, row.last_sign_in_at]] : [])),
    );
  },

  async getUnitShortNames() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("unit_short_names");
    if (error) fail("leer quiénes viven en cada vivienda", error);
    return (data ?? []).map((row) => ({ unitId: row.unit_id, name: row.short_name }));
  },

  async addVehicle(unitId, plate) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("vehicles").insert({ community_id: communityId, unit_id: unitId, plate });
    return error ? changeError("agregar la patente", error) : { ok: true };
  },

  async getHousehold(unitId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("unit_household", { p_unit_id: unitId });
    if (error) fail("leer las personas de la vivienda", error);
    return data.map((person) => ({
      id: person.id,
      name: person.full_name,
      rut: person.rut ?? undefined,
      foreignId: person.foreign_id ?? undefined,
    }));
  },

  async getAdministrationEmails() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("maintenance_alert_emails");
    if (error) fail("leer los correos de la administración", error);
    return data ?? [];
  },

  async getContactChangeConciergeEmails() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("contact_change_concierge_emails");
    if (error) fail("leer el correo de conserjería", error);
    return data ?? [];
  },

  async deleteVehicle(vehicleId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("vehicles").delete().eq("id", vehicleId).select("id");
    if (error) return changeError("quitar la patente", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async getCurrentMember() {
    const supabase = await createSupabaseClient();
    // * getClaims() verifica la firma del token; getSession() solo lo lee de la cookie.
    const { data: auth } = await supabase.auth.getClaims();
    const userId = auth?.claims.sub;
    if (!userId) return null;

    // * Si el super administrador la bloqueó, la app le muestra el aviso y le quita la gestión (getSession).
    const [{ data: person, error }, { data: blocked, error: blockedError }] = await Promise.all([
      supabase
        .from("people")
        .select(
          "id, full_name, email, role, committee_responsible, unit_members(relation, units(id, label, rented)), privacy_notice_reads(version)",
        )
        .eq("auth_user_id", userId)
        .eq("active", true)
        .maybeSingle(),
      supabase.rpc("current_person_blocked"),
    ]);
    if (error) fail("leer tu perfil", error);
    if (blockedError) fail("revisar si tu cuenta está bloqueada", blockedError);
    if (!person) return null;

    const units = person.unit_members
      .flatMap((member) => (member.units ? [{ ...member.units, relation: member.relation }] : []))
      .toSorted(byLabel);
    return {
      resident: {
        id: person.id,
        name: person.full_name,
        email: person.email ?? "",
        unitId: units[0]?.id,
        role: person.role,
        blocked,
        committeeResponsible: person.committee_responsible,
        privacyNoticeRead: person.privacy_notice_reads?.version ?? null,
      },
      units,
    };
  },
};
