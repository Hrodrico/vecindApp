import { downloadPhoto, storePhoto } from "@/lib/photo-files";
import { supabaseFiles } from "../files";
import { createSupabaseClient } from "../server";
import { changeError, fail } from "../errors";
import type { LogbookEntry, LogbookKind, LogbookStatus } from "@/types/content";
import type { Database } from "@/types/database";
import { duplicateMessages, type LogbookStore } from "@/lib/store/types";
import { communityId } from "./shared";

const LOGBOOK_BUCKET = "logbook";

const LOGBOOK_COLUMNS =
  "id, kind, occurred_at, activity, notes, unit_id, status, response, responded_at, responder_role, author_id, author_role, concierge_id, created_at, edited_at, logbook_entry_versions(activity, notes, unit_id, replaced_at), logbook_photos(id, width, height, sort_order)";

type LogbookRow = Pick<
  Database["public"]["Tables"]["logbook_entries"]["Row"],
  | "id"
  | "kind"
  | "occurred_at"
  | "activity"
  | "notes"
  | "unit_id"
  | "status"
  | "response"
  | "responded_at"
  | "responder_role"
  | "author_id"
  | "author_role"
  | "concierge_id"
  | "created_at"
  | "edited_at"
> & {
  logbook_entry_versions: { activity: string; notes: string; unit_id: string | null; replaced_at: string }[];
  logbook_photos: { id: string; width: number; height: number; sort_order: number }[];
};

function toLogbookEntry(row: LogbookRow): LogbookEntry {
  return {
    id: row.id,
    kind: row.kind as LogbookKind,
    occurredAt: row.occurred_at,
    activity: row.activity,
    notes: row.notes,
    unitId: row.unit_id,
    status: row.status as LogbookStatus | null,
    response: row.response,
    respondedAt: row.responded_at,
    responderRole: row.responder_role,
    authorId: row.author_id,
    authorRole: row.author_role,
    conciergeId: row.concierge_id,
    createdAt: row.created_at,
    editedAt: row.edited_at,
    versions: row.logbook_entry_versions
      .map((version) => ({
        activity: version.activity,
        notes: version.notes,
        unitId: version.unit_id,
        replacedAt: version.replaced_at,
      }))
      .toSorted((a, b) => a.replacedAt.localeCompare(b.replacedAt)),
    photos: row.logbook_photos
      .map((photo) => ({ id: photo.id, width: photo.width, height: photo.height, sortOrder: photo.sort_order }))
      .toSorted((a, b) => a.sortOrder - b.sortOrder),
  };
}

/** Libro de novedades. */
export const logbookStore: LogbookStore = {
  async getLogbookEntries({ from, to }) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("logbook_entries")
      .select(LOGBOOK_COLUMNS)
      .eq("community_id", communityId)
      .gte("occurred_at", from)
      .lt("occurred_at", to)
      .order("occurred_at", { ascending: false })
      .limit(500);
    if (error) fail("leer el libro de novedades", error);
    return data.map(toLogbookEntry);
  },

  async getOpenLogbookComplaints() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("logbook_entries")
      .select(LOGBOOK_COLUMNS)
      .eq("community_id", communityId)
      .eq("status", "open")
      .order("occurred_at", { ascending: true })
      .limit(100);
    if (error) fail("leer los reclamos abiertos", error);
    return data.map(toLogbookEntry);
  },

  async getLogbookEntry(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("logbook_entries").select(LOGBOOK_COLUMNS).eq("id", id).maybeSingle();
    if (error && error.code !== "22P02") fail("leer el registro", error);
    return data ? toLogbookEntry(data) : null;
  },

  async addLogbookEntry(input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("add_logbook_entry", {
      p_kind: input.kind,
      p_occurred_at: input.occurredAt,
      p_activity: input.activity,
      p_notes: input.notes,
      // * La función acepta null: sin vivienda.
      p_unit_id: input.unitId as string,
    });
    return error ? changeError("anotar en el libro", error) : { ok: true, id: data };
  },

  async addLogbookPhoto(id, photo) {
    const supabase = await createSupabaseClient();
    try {
      await storePhoto(supabaseFiles(supabase), LOGBOOK_BUCKET, id, photo, ({ path, thumbPath }) =>
        supabase.from("logbook_photos").insert({
          community_id: communityId,
          entry_id: id,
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

  async correctLogbookEntry(id, input) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("correct_logbook_entry", {
      p_id: id,
      p_activity: input.activity,
      p_notes: input.notes,
      p_unit_id: input.unitId as string,
    });
    return error ? changeError("corregir el registro", error) : { ok: true };
  },

  async answerLogbookComplaint(id, { response, close }) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("answer_logbook_complaint", {
      p_id: id,
      p_response: response,
      p_close: close,
    });
    return error ? changeError("responder el reclamo", error) : { ok: true };
  },

  async getLogbookPhoto(photoId, thumb) {
    const supabase = await createSupabaseClient();
    const { data: photo } = await supabase
      .from("logbook_photos")
      .select("storage_path, thumb_path")
      .eq("id", photoId)
      .maybeSingle();
    return photo ? downloadPhoto(supabaseFiles(supabase), LOGBOOK_BUCKET, photo, thumb) : null;
  },

  async getLogbookPhrases() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("logbook_phrases")
      .select("id, text, notes")
      .eq("community_id", communityId)
      .order("text");
    if (error) fail("leer las frases rápidas", error);
    return data;
  },

  async saveLogbookPhrase({ text, notes }, id) {
    const supabase = await createSupabaseClient();
    const { data, error } = id
      ? await supabase.from("logbook_phrases").update({ text, notes }).eq("id", id).select("id")
      : await supabase.from("logbook_phrases").insert({ text, notes, community_id: communityId }).select("id");
    if (error?.code === "23505") return { ok: false, message: duplicateMessages.logbookPhrase };
    if (error) fail("guardar la frase rápida", error);
    return data.length ? { ok: true } : { ok: false, message: "La frase rápida ya no existe." };
  },

  async deleteLogbookPhrase(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("logbook_phrases").delete().eq("id", id).select("id");
    if (error) fail("borrar la frase rápida", error);
    return data.length ? { ok: true } : { ok: false, message: "La frase rápida ya no existe." };
  },
};
