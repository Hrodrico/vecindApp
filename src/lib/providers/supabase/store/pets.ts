import { petRow } from "@/lib/store/pet-row";
import { downloadPhoto, photoFiles, removePhotoFiles, storePhoto } from "@/lib/photo-files";
import { supabaseFiles } from "../files";
import { createSupabaseClient } from "../server";
import { changeError, fail } from "../errors";
import type {
  Pet,
  PetNoticeOutcome,
  PetNoticeReason,
  PetRemovalOutcome,
  PetRemovalReason,
  PetReportKind,
  PetReportSpecies,
  PetSex,
  PetSize,
  PetSpecies,
} from "@/types/content";
import type { Database } from "@/types/database";
import type { PetsStore } from "@/lib/store/types";
import { communityId, notAllowed } from "./shared";

const PETS_BUCKET = "pets";
/** Carpeta de las fotos de los avisos de los vecinos: solo las ve el personal (políticas de Storage). */
const REPORTS_FOLDER = "avisos";

const PET_COLUMNS =
  "id, unit_id, name, species, species_other, sex, size, color, breed, birth_month, national_registry, chip, last_vaccine_on, active, managed, lost_at, lost_note, lost_contact_name, lost_contact_phone, created_at, pet_photos(id, width, height, sort_order)";

type PetRow = Pick<
  Database["public"]["Tables"]["pets"]["Row"],
  | "id"
  | "unit_id"
  | "name"
  | "species"
  | "species_other"
  | "sex"
  | "size"
  | "color"
  | "breed"
  | "birth_month"
  | "national_registry"
  | "chip"
  | "last_vaccine_on"
  | "active"
  | "managed"
  | "lost_at"
  | "lost_note"
  | "lost_contact_name"
  | "lost_contact_phone"
  | "created_at"
> & { pet_photos: { id: string; width: number; height: number; sort_order: number }[] };

const toPet = (row: PetRow): Pet => ({
  id: row.id,
  unitId: row.unit_id,
  name: row.name,
  species: row.species as PetSpecies,
  speciesOther: row.species_other ?? undefined,
  sex: (row.sex as PetSex | null) ?? undefined,
  size: (row.size as PetSize | null) ?? undefined,
  color: row.color ?? undefined,
  breed: row.breed ?? undefined,
  // * La base guarda el primer día del mes ("2023-05-01"); la app, "2023-05".
  birthMonth: row.birth_month?.slice(0, 7),
  nationalRegistry: row.national_registry ?? undefined,
  chip: row.chip ?? undefined,
  lastVaccineOn: row.last_vaccine_on ?? undefined,
  active: row.active,
  managed: row.managed,
  lostAt: row.lost_at ?? undefined,
  lostNote: row.lost_note ?? undefined,
  lostContactName: row.lost_contact_name ?? undefined,
  lostContactPhone: row.lost_contact_phone ?? undefined,
  createdAt: row.created_at,
  photos: row.pet_photos
    .map((photo) => ({ id: photo.id, width: photo.width, height: photo.height, sortOrder: photo.sort_order }))
    .toSorted((a, b) => a.sortOrder - b.sortOrder),
});

/** Censo de mascotas. */
export const petsStore: PetsStore = {
  async getPets({ unitId }) {
    const supabase = await createSupabaseClient();
    let query = supabase.from("pets").select(PET_COLUMNS).eq("community_id", communityId).eq("active", true);
    if (unitId) query = query.eq("unit_id", unitId);
    const { data, error } = await query.order("name");
    if (error) fail("leer las mascotas", error);
    return data.map(toPet);
  },

  async getPet(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("pets").select(PET_COLUMNS).eq("id", id).maybeSingle();
    if (error && error.code !== "22P02") fail("leer la mascota", error);
    return data ? toPet(data) : null;
  },

  async getLostPets() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("pets")
      .select(PET_COLUMNS)
      .eq("community_id", communityId)
      .eq("active", true)
      .not("lost_at", "is", null)
      .order("lost_at", { ascending: false });
    if (error) fail("leer las mascotas perdidas", error);
    return data.map(toPet);
  },

  async createPet(unitId, input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("pets")
      .insert({ community_id: communityId, unit_id: unitId, ...petRow(input) })
      .select("id")
      .single();
    return error ? changeError("registrar la mascota", error) : { ok: true, id: data.id };
  },

  async updatePet(id, input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("pets").update(petRow(input)).eq("id", id).select("id");
    if (error) return changeError("editar la mascota", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async addPetPhoto(petId, photo) {
    const supabase = await createSupabaseClient();
    try {
      await storePhoto(supabaseFiles(supabase), PETS_BUCKET, petId, photo, ({ path, thumbPath }) =>
        supabase.from("pet_photos").insert({
          community_id: communityId,
          pet_id: petId,
          storage_path: path,
          thumb_path: thumbPath,
          width: photo.width,
          height: photo.height,
          sort_order: photo.sortOrder,
        }),
      );
      return { ok: true };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "No se pudo subir la foto." };
    }
  },

  async deletePetPhoto(petId, photoId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("pet_photos")
      .delete()
      .eq("id", photoId)
      .eq("pet_id", petId)
      .select("storage_path, thumb_path");
    if (error) return changeError("quitar la foto", error);
    if (!data.length) return notAllowed;
    await removePhotoFiles(supabaseFiles(supabase), PETS_BUCKET, photoFiles(data));
    return { ok: true };
  },

  async getPetPhoto(photoId, thumb) {
    const supabase = await createSupabaseClient();
    const { data: photo } = await supabase
      .from("pet_photos")
      .select("storage_path, thumb_path")
      .eq("id", photoId)
      .maybeSingle();
    return photo ? downloadPhoto(supabaseFiles(supabase), PETS_BUCKET, photo, thumb) : null;
  },

  async setPetActive(id, active) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("pets").update({ active }).eq("id", id).select("id");
    if (error) return changeError(active ? "reactivar la mascota" : "dar de baja la mascota", error);
    return data.length ? { ok: true } : notAllowed;
  },

  async reportLostPet(id, note) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("report_lost_pet", { p_id: id, p_note: note ?? "" });
    return error ? changeError("reportar la mascota perdida", error) : { ok: true };
  },

  async markPetFound(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("mark_pet_found", { p_id: id });
    return error ? changeError("marcar la mascota encontrada", error) : { ok: true };
  },

  async getPetNotices({ petId, open }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("pet_notices")
      // ! Sin `created_by`: la base no lo entrega (nadie sabe quién avisó).
      .select("id, pet_id, reason, note, created_at, on_way_name, closed_at, outcome")
      .eq("community_id", communityId);
    if (petId) query = query.eq("pet_id", petId);
    if (open) query = query.is("closed_at", null);
    const { data, error } = await query.order("created_at", { ascending: false });
    if (error) fail("leer los avisos de mascotas", error);
    return data.map((row) => ({
      id: row.id,
      petId: row.pet_id,
      reason: row.reason as PetNoticeReason,
      note: row.note ?? undefined,
      createdAt: row.created_at,
      onWayName: row.on_way_name ?? undefined,
      closedAt: row.closed_at ?? undefined,
      outcome: (row.outcome as PetNoticeOutcome | null) ?? undefined,
    }));
  },

  async sendPetNotice(petId, { reason, note }) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("send_pet_notice", { p_pet_id: petId, p_reason: reason, p_note: note ?? "" });
    return error ? changeError("avisar a la casa", error) : { ok: true };
  },

  async answerPetNotice(id, answer) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("answer_pet_notice", { p_id: id, p_answer: answer });
    return error ? changeError("responder el aviso", error) : { ok: true };
  },

  async closePetNotice(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("close_pet_notice", { p_id: id });
    return error ? changeError("cerrar el aviso", error) : { ok: true };
  },

  async getPetRemovals({ petId, open }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("pet_removals")
      .select("id, pet_id, reason, note, requested_by, created_at, closed_at, outcome, reply")
      .eq("community_id", communityId);
    if (petId) query = query.eq("pet_id", petId);
    if (open) query = query.is("closed_at", null);
    const { data, error } = await query.order("created_at", { ascending: false });
    if (error) fail("leer las solicitudes de baja", error);
    return data.map((row) => ({
      id: row.id,
      petId: row.pet_id,
      reason: row.reason as PetRemovalReason,
      note: row.note ?? undefined,
      requestedBy: row.requested_by,
      createdAt: row.created_at,
      closedAt: row.closed_at ?? undefined,
      outcome: (row.outcome as PetRemovalOutcome | null) ?? undefined,
      reply: row.reply ?? undefined,
    }));
  },

  async requestPetRemoval(petId, { reason, note }) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("request_pet_removal", { p_pet_id: petId, p_reason: reason, p_note: note });
    return error ? changeError("pedir la baja", error) : { ok: true };
  },

  async reviewPetRemoval(id, approve, reply) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("review_pet_removal", { p_id: id, p_approve: approve, p_reply: reply });
    return error ? changeError("responder la solicitud", error) : { ok: true };
  },

  async setPetManaged(petId, managed) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_pet_managed", { p_pet_id: petId, p_managed: managed });
    return error ? changeError("cambiar quién autoriza la baja", error) : { ok: true };
  },

  async getPetReports() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("pet_reports")
      // ! Sin `created_by`: la base no lo entrega (ni la caseta sabe quién avisó).
      .select("id, kind, species, place, photo_path, created_at")
      .eq("community_id", communityId)
      .is("closed_at", null)
      .order("created_at", { ascending: false });
    if (error) fail("leer los avisos de los vecinos", error);
    return data.map((row) => ({
      id: row.id,
      kind: row.kind as PetReportKind,
      species: row.species as PetReportSpecies,
      place: row.place,
      hasPhoto: Boolean(row.photo_path),
      createdAt: row.created_at,
    }));
  },

  async getRecentPetReports() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("recent_pet_reports");
    if (error) fail("leer los avisos recientes", error);
    return data.map((row) => ({ kind: row.kind as PetReportKind, species: row.species as PetReportSpecies }));
  },

  async reportPet({ kind, species, place }, photo) {
    const supabase = await createSupabaseClient();
    const fields = { p_kind: kind, p_species: species, p_place: place };
    if (!photo) {
      const { error } = await supabase.rpc("report_pet", fields);
      return error ? changeError("avisar a la conserjería", error) : { ok: true };
    }
    let rejected: Parameters<typeof changeError>[1] | null = null;
    try {
      await storePhoto(
        supabaseFiles(supabase),
        PETS_BUCKET,
        REPORTS_FOLDER,
        { ...photo, sortOrder: 0 },
        async ({ path, thumbPath }) => {
          const { error } = await supabase.rpc("report_pet", {
            ...fields,
            p_photo_path: path,
            p_photo_thumb_path: thumbPath ?? undefined,
          });
          rejected = error;
          return { error };
        },
      );
      return { ok: true };
    } catch (error) {
      // * Lo que rechazó la base (ej: el máximo diario) se dice tal cual; lo demás es la foto.
      if (rejected) return changeError("avisar a la conserjería", rejected);
      return { ok: false, message: error instanceof Error ? error.message : "No se pudo subir la foto." };
    }
  },

  async closePetReport(id, outcome) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("close_pet_report", { p_id: id, p_outcome: outcome });
    return error ? changeError("cerrar el aviso", error) : { ok: true };
  },

  async getPetReportPhoto(id, thumb) {
    const supabase = await createSupabaseClient();
    const { data } = await supabase
      .from("pet_reports")
      .select("photo_path, photo_thumb_path")
      .eq("id", id)
      .maybeSingle();
    return data?.photo_path
      ? downloadPhoto(
          supabaseFiles(supabase),
          PETS_BUCKET,
          { storage_path: data.photo_path, thumb_path: data.photo_thumb_path },
          thumb,
        )
      : null;
  },

  async sendPetReminder(species) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("send_pet_reminder", { p_species: species });
    if (!error) return { ok: true, units: data };
    const failed = changeError("enviar el recordatorio", error);
    return failed.ok ? { ok: false, message: "No se pudo enviar el recordatorio." } : failed;
  },

  async getPetNotifications() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("notification_settings").select("pets").maybeSingle();
    if (error) fail("leer tus avisos", error);
    return data?.pets ?? true;
  },

  async setPetNotifications(_personId, enabled) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_own_pet_notifications", { p_enabled: enabled });
    return error ? changeError("guardar tus avisos", error) : { ok: true };
  },
};
