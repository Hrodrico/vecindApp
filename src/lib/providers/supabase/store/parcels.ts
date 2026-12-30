import { downloadPhoto, storePhoto } from "@/lib/photo-files";
import { supabaseFiles } from "../files";
import { createSupabaseClient } from "../server";
import { changeError, fail } from "../errors";
import { DEFAULT_PARCEL_SETTINGS } from "@/lib/parcels";
import type { Parcel, ParcelCloseReason, ParcelInstruction, ParcelStatus } from "@/types/content";
import type { Database } from "@/types/database";
import type { ParcelsStore } from "@/lib/store/types";
import { communityId, iso, notAllowed } from "./shared";

const PARCELS_BUCKET = "parcels";

const PARCEL_COLUMNS =
  "id, unit_id, recipient_id, recipient_name, for_holders, packages, courier, courier_other, description, fragile, refrigerated, letter, important, photo_width, photo_height, status, received_at, moved_at, received_concierge_id, not_mine_at, authorized_name, authorized_rut, authorized_foreign_id, delivered_at, delivered_to_id, delivered_to_name, delivered_concierge_id, delivery_note, closed_at, close_reason, close_note";

type ParcelRow = Pick<
  Database["public"]["Tables"]["parcels"]["Row"],
  | "id"
  | "unit_id"
  | "recipient_id"
  | "recipient_name"
  | "for_holders"
  | "packages"
  | "courier"
  | "courier_other"
  | "description"
  | "fragile"
  | "refrigerated"
  | "letter"
  | "important"
  | "photo_width"
  | "photo_height"
  | "status"
  | "received_at"
  | "moved_at"
  | "received_concierge_id"
  | "not_mine_at"
  | "authorized_name"
  | "authorized_rut"
  | "authorized_foreign_id"
  | "delivered_at"
  | "delivered_to_id"
  | "delivered_to_name"
  | "delivered_concierge_id"
  | "delivery_note"
  | "closed_at"
  | "close_reason"
  | "close_note"
>;

const toParcel = (row: ParcelRow): Parcel => ({
  id: row.id,
  unitId: row.unit_id,
  recipientId: row.recipient_id ?? undefined,
  recipientName: row.recipient_name,
  forHolders: row.for_holders,
  packages: row.packages,
  courier: row.courier,
  courierOther: row.courier_other ?? undefined,
  description: row.description ?? undefined,
  fragile: row.fragile,
  refrigerated: row.refrigerated,
  letter: row.letter,
  important: row.important,
  photo: row.photo_width && row.photo_height ? { width: row.photo_width, height: row.photo_height } : undefined,
  status: row.status as ParcelStatus,
  receivedAt: iso(row.received_at),
  movedAt: row.moved_at ? iso(row.moved_at) : undefined,
  receivedConciergeId: row.received_concierge_id ?? undefined,
  notMineAt: row.not_mine_at ? iso(row.not_mine_at) : undefined,
  authorized: row.authorized_name
    ? {
        name: row.authorized_name,
        rut: row.authorized_rut ?? undefined,
        foreignId: row.authorized_foreign_id ?? undefined,
      }
    : undefined,
  deliveredAt: row.delivered_at ? iso(row.delivered_at) : undefined,
  deliveredToId: row.delivered_to_id ?? undefined,
  deliveredToName: row.delivered_to_name ?? undefined,
  deliveredConciergeId: row.delivered_concierge_id ?? undefined,
  deliveryNote: row.delivery_note ?? undefined,
  closedAt: row.closed_at ? iso(row.closed_at) : undefined,
  closeReason: (row.close_reason as ParcelCloseReason | null) ?? undefined,
  closeNote: row.close_note ?? undefined,
});

/** Argumento sin valor: los tipos generados no dicen que la función acepta null. */
const orNull = (value: string | undefined) => (value ?? null) as string;

/** Encomiendas. */
export const parcelsStore: ParcelsStore = {
  // * Con RLS, el personal lee todas y cada vecino solo las suyas.
  async getParcels({ viewer, own, status, from, to }) {
    const supabase = await createSupabaseClient();
    let query = supabase.from("parcels").select(PARCEL_COLUMNS).eq("community_id", communityId);
    if (status) query = query.eq("status", status);
    if (from) query = query.gte("received_at", from.toISOString());
    if (to) query = query.lt("received_at", to.toISOString());
    // * Para un vecino ya lo hace RLS; quien ve todas debe pedirlo.
    if (own && viewer.manager)
      query = query.or(
        [
          `recipient_id.eq.${viewer.id}`,
          ...viewer.holderUnitIds.map((unitId) => `and(for_holders.is.true,unit_id.eq.${unitId})`),
        ].join(","),
      );
    const { data, error } = await query.order("received_at", { ascending: false });
    if (error) fail("leer las encomiendas", error);
    return data.map(toParcel);
  },

  async getParcel(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("parcels").select(PARCEL_COLUMNS).eq("id", id).maybeSingle();
    if (error && error.code !== "22P02") fail("leer la encomienda", error);
    return data ? toParcel(data) : null;
  },

  async registerParcel(input, expectedId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("register_parcel", {
      p_unit_id: input.unitId,
      p_recipient_id: orNull(input.recipientId),
      p_recipient_name: orNull(input.recipientName),
      p_packages: input.packages,
      p_courier: input.courier,
      p_courier_other: orNull(input.courierOther),
      p_description: orNull(input.description),
      p_fragile: input.fragile,
      p_refrigerated: input.refrigerated,
      p_expected_id: expectedId,
      p_letter: input.letter,
    });
    return error ? changeError("registrar la encomienda", error) : { ok: true, id: data };
  },

  async setParcelPhoto(id, photo) {
    const supabase = await createSupabaseClient();
    try {
      await storePhoto(supabaseFiles(supabase), PARCELS_BUCKET, id, photo, ({ path, thumbPath }) =>
        supabase.rpc("set_parcel_photo", {
          p_id: id,
          p_path: path,
          p_thumb_path: thumbPath as string,
          p_width: photo.width,
          p_height: photo.height,
        }),
      );
      return { ok: true };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "No se pudo subir la foto." };
    }
  },

  async getParcelPhoto(id, _viewer, thumb) {
    const supabase = await createSupabaseClient();
    const { data } = await supabase.from("parcels").select("photo_path, photo_thumb_path").eq("id", id).maybeSingle();
    return data?.photo_path
      ? downloadPhoto(
          supabaseFiles(supabase),
          PARCELS_BUCKET,
          { storage_path: data.photo_path, thumb_path: data.photo_thumb_path },
          thumb,
        )
      : null;
  },

  async correctParcel(id, recipient) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("correct_parcel", {
      p_id: id,
      p_unit_id: recipient.unitId,
      p_recipient_id: orNull(recipient.recipientId),
      p_recipient_name: orNull(recipient.recipientName),
    });
    return error ? changeError("corregir la encomienda", error) : { ok: true };
  },

  async rejectParcel(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("reject_parcel", { p_id: id });
    return error ? changeError("avisar que no es tuya", error) : { ok: true };
  },

  async authorizeParcel(id, authorized) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("authorize_parcel", {
      p_id: id,
      p_name: orNull(authorized?.name),
      p_rut: orNull(authorized?.rut),
      p_foreign_id: orNull(authorized?.foreignId),
    });
    return error ? changeError("guardar la autorización", error) : { ok: true };
  },

  async deliverParcel(id, personId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("deliver_parcel", { p_id: id, p_person_id: personId ?? undefined });
    return error ? changeError("entregar la encomienda", error) : { ok: true };
  },

  async noteParcelDelivery(id, note) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("note_parcel_delivery", { p_id: id, p_note: note ?? "" });
    return error ? changeError("guardar la nota", error) : { ok: true };
  },

  async closeParcel(id, reason, note) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("close_parcel", { p_id: id, p_reason: reason, p_note: note });
    return error ? changeError("cerrar la encomienda", error) : { ok: true };
  },

  async getExpectedParcels({ personId }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("expected_parcels")
      .select("id, unit_id, person_id, courier, courier_other, expected_on, letter, instruction, note")
      .eq("community_id", communityId);
    if (personId) query = query.eq("person_id", personId);
    const { data, error } = await query;
    if (error) fail("leer las encomiendas esperadas", error);
    return data.map((row) => ({
      id: row.id,
      unitId: row.unit_id,
      personId: row.person_id,
      courier: row.courier,
      courierOther: row.courier_other ?? undefined,
      expectedOn: row.expected_on,
      letter: row.letter,
      instruction: row.instruction as ParcelInstruction,
      note: row.note ?? undefined,
    }));
  },

  async addExpectedParcel(input, personId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("expected_parcels").insert({
      community_id: communityId,
      unit_id: input.unitId,
      person_id: personId,
      courier: input.courier,
      courier_other: input.courierOther ?? null,
      expected_on: input.expectedOn,
      letter: input.letter,
      instruction: input.instruction,
      note: input.note ?? null,
    });
    return error ? changeError("anunciar la encomienda", error) : { ok: true };
  },

  async deleteExpectedParcel(id, personId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("expected_parcels").delete().eq("id", id).eq("person_id", personId);
    return error ? changeError("quitar el anuncio", error) : { ok: true };
  },

  async refuseExpectedParcel(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("refuse_expected_parcel", { p_expected_id: id });
    return error ? changeError("registrar que no se recibió", error) : { ok: true };
  },

  async getParcelSettings() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .select("parcel_reminder_days, parcel_admin_alert_days")
      .eq("community_id", communityId)
      .maybeSingle();
    if (error) fail("leer los avisos de encomiendas", error);
    return data
      ? { reminderDays: data.parcel_reminder_days, adminAlertDays: data.parcel_admin_alert_days }
      : DEFAULT_PARCEL_SETTINGS;
  },

  async setParcelSettings({ reminderDays, adminAlertDays }) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("community_settings")
      .update({ parcel_reminder_days: reminderDays, parcel_admin_alert_days: adminAlertDays })
      .eq("community_id", communityId)
      .select("community_id");
    if (error) return changeError("cambiar los avisos de encomiendas", error);
    return data.length ? { ok: true } : notAllowed;
  },
};
