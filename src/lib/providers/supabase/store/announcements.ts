import { downloadPhoto, photoFiles, removePhotoFiles, storePhoto } from "@/lib/photo-files";
import { supabaseFiles } from "../files";
import { createSupabaseClient } from "../server";
import { changeError, fail } from "../errors";
import type { Announcement, AnnouncementEdit, AnnouncementKind } from "@/types/content";
import type { Database } from "@/types/database";
import { duplicateMessages, type AnnouncementsStore } from "@/lib/store/types";
import { config, communityId, iso, notAllowed } from "./shared";

const ANNOUNCEMENTS_BUCKET = "announcements";

const ANNOUNCEMENT_COLUMNS =
  "id, kind, title, body, event_on, from_time, to_time, visible_until, push, published_at, resolved_at, edited_at, author_id, author_role, concierge_id, document_name, document_bytes, announcement_units(unit_id), announcement_photos(id, width, height, sort_order), announcement_reads(person_id)";

type AnnouncementRow = Pick<
  Database["public"]["Tables"]["announcements"]["Row"],
  | "id"
  | "kind"
  | "title"
  | "body"
  | "event_on"
  | "from_time"
  | "to_time"
  | "visible_until"
  | "push"
  | "published_at"
  | "resolved_at"
  | "edited_at"
  | "author_id"
  | "author_role"
  | "concierge_id"
  | "document_name"
  | "document_bytes"
> & {
  announcement_units: { unit_id: string }[];
  announcement_photos: { id: string; width: number; height: number; sort_order: number }[];
  announcement_reads: { person_id: string }[];
};

const toAnnouncement = (row: AnnouncementRow): Announcement => ({
  id: row.id,
  kind: row.kind as AnnouncementKind,
  title: row.title,
  body: row.body,
  eventOn: row.event_on ?? undefined,
  // * "10:00:00" → "10:00".
  fromTime: row.from_time?.slice(0, 5),
  toTime: row.to_time?.slice(0, 5),
  visibleUntil: row.visible_until,
  unitIds: row.announcement_units.map((unit) => unit.unit_id),
  push: row.push,
  authorRole: row.author_role,
  authorId: row.author_id ?? undefined,
  conciergeId: row.concierge_id ?? undefined,
  photos: row.announcement_photos
    .toSorted((a, b) => a.sort_order - b.sort_order)
    .map(({ id, width, height, sort_order }) => ({ id, width, height, sortOrder: sort_order })),
  document:
    row.document_name && row.document_bytes ? { name: row.document_name, bytes: row.document_bytes } : undefined,
  publishedAt: iso(row.published_at ?? new Date(0).toISOString()),
  resolvedAt: row.resolved_at ? iso(row.resolved_at) : undefined,
  editedAt: row.edited_at ? iso(row.edited_at) : undefined,
  // * RLS entrega solo las lecturas propias.
  read: row.announcement_reads.length > 0,
});

/**
 * Contenido de un aviso como argumentos de create_announcement() y update_announcement().
 * * Los tipos generados no saben que un argumento admite null: un aviso puede no tener fecha ni horas.
 */
const announcementArgs = (input: AnnouncementEdit) => ({
  p_title: input.title,
  p_body: input.body,
  p_event_on: (input.eventOn ?? null) as string,
  p_from_time: (input.fromTime ?? null) as string,
  p_to_time: (input.toTime ?? null) as string,
  p_visible_until: input.visibleUntil,
});

/** Avisos y avisos rápidos. */
export const announcementsStore: AnnouncementsStore = {
  async getAnnouncements() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("announcements")
      .select(ANNOUNCEMENT_COLUMNS)
      .eq("community_id", communityId)
      .not("published_at", "is", null)
      .order("published_at", { ascending: false })
      .limit(200);
    if (error) fail("leer los avisos", error);
    return data.map(toAnnouncement);
  },

  async getAnnouncement(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("announcements")
      .select(ANNOUNCEMENT_COLUMNS)
      .eq("id", id)
      .not("published_at", "is", null)
      .maybeSingle();
    if (error && error.code !== "22P02") fail("leer el aviso", error);
    return data ? toAnnouncement(data) : null;
  },

  async getAnnouncementAuthorId(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("announcements").select("author_id").eq("id", id).maybeSingle();
    if (error && error.code !== "22P02") fail("leer el aviso", error);
    return data?.author_id ?? null;
  },

  async createAnnouncement(input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("create_announcement", {
      p_kind: input.kind,
      p_unit_ids: input.unitIds,
      p_push: input.push,
      ...announcementArgs(input),
    });
    return error ? changeError("publicar el aviso", error) : { ok: true, id: data };
  },

  async addAnnouncementPhoto(id, photo) {
    const supabase = await createSupabaseClient();
    try {
      await storePhoto(supabaseFiles(supabase), ANNOUNCEMENTS_BUCKET, id, photo, ({ path, thumbPath }) =>
        supabase.from("announcement_photos").insert({
          community_id: communityId,
          announcement_id: id,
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

  async setAnnouncementDocument(id, { name, bytes }) {
    const supabase = await createSupabaseClient();
    const path = `${communityId}/${id}/${crypto.randomUUID()}.pdf`;
    const files = supabaseFiles(supabase);
    const uploaded = await files.upload(ANNOUNCEMENTS_BUCKET, path, bytes, "application/pdf");
    if (!uploaded.ok) return { ok: false, message: "No se pudo subir el documento. Inténtalo de nuevo." };
    const { error } = await supabase.rpc("set_announcement_document", {
      p_id: id,
      p_path: path,
      p_name: name,
      p_bytes: bytes.length,
    });
    if (!error) return { ok: true };
    await removePhotoFiles(files, ANNOUNCEMENTS_BUCKET, [path]);
    return changeError("guardar el documento", error);
  },

  async publishAnnouncement(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("publish_announcement", { p_id: id });
    return error ? changeError("publicar el aviso", error) : { ok: true };
  },

  async updateAnnouncement(id, input) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("update_announcement", { p_id: id, ...announcementArgs(input) });
    return error ? changeError("corregir el aviso", error) : { ok: true };
  },

  async resolveAnnouncement(id, resolved) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("resolve_announcement", { p_id: id, p_resolved: resolved });
    return error ? changeError("cambiar el aviso", error) : { ok: true };
  },

  async deleteAnnouncement(id) {
    const supabase = await createSupabaseClient();
    // * Sus archivos se leen antes: al borrar el aviso se van los registros de las fotos.
    const { data: files } = await supabase
      .from("announcements")
      .select("document_path, announcement_photos(storage_path, thumb_path)")
      .eq("id", id)
      .maybeSingle();
    const { data, error } = await supabase.from("announcements").delete().eq("id", id).select("id");
    if (error) return changeError("borrar el aviso", error);
    if (!data.length) return notAllowed;
    if (files)
      await removePhotoFiles(supabaseFiles(supabase), ANNOUNCEMENTS_BUCKET, [
        ...photoFiles(files.announcement_photos),
        ...(files.document_path ? [files.document_path] : []),
      ]);
    return { ok: true };
  },

  async getAnnouncementPhoto(photoId, thumb) {
    const supabase = await createSupabaseClient();
    const { data: photo } = await supabase
      .from("announcement_photos")
      .select("storage_path, thumb_path")
      .eq("id", photoId)
      .maybeSingle();
    return photo ? downloadPhoto(supabaseFiles(supabase), ANNOUNCEMENTS_BUCKET, photo, thumb) : null;
  },

  async getAnnouncementDocument(id) {
    const supabase = await createSupabaseClient();
    const { data: row } = await supabase
      .from("announcements")
      .select("document_path, document_name")
      .eq("id", id)
      .maybeSingle();
    if (!row?.document_path || !row.document_name) return null;
    const bytes = await supabaseFiles(supabase).download(ANNOUNCEMENTS_BUCKET, row.document_path);
    return bytes && { bytes, name: row.document_name };
  },

  async markAnnouncementRead(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("mark_announcement_read", { p_id: id });
    if (error && error.code !== "22P02") fail("marcar el aviso como leído", error);
  },

  async getAnnouncementReadCounts(ids) {
    if (!ids.length) return {};
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("announcement_read_counts", { p_ids: ids });
    if (error) fail("leer cuántas viviendas leyeron los avisos", error);
    return Object.fromEntries(
      data.map((row) => [row.announcement_id, { read: row.read_units, total: row.total_units }]),
    );
  },

  async getAnnouncementReaders(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.rpc("announcement_readers", { p_id: id });
    if (error) fail("leer quiénes leyeron el aviso", error);
    return data.map((row) => ({ name: row.person_name, unitLabel: row.unit_label, readAt: iso(row.read_at) }));
  },

  async getAnnouncementTemplates() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("announcement_templates")
      .select("id, kind, title, body, visible_days, push")
      .eq("community_id", communityId);
    if (error) fail("leer los avisos rápidos", error);
    return data
      .map(({ visible_days, kind, ...row }) => ({ ...row, kind: kind as AnnouncementKind, visibleDays: visible_days }))
      .toSorted((a, b) => a.title.localeCompare(b.title, config.locale));
  },

  async saveAnnouncementTemplate(input, id) {
    const supabase = await createSupabaseClient();
    const row = {
      kind: input.kind,
      title: input.title,
      body: input.body,
      visible_days: input.visibleDays,
      push: input.push,
    };
    const { data, error } = id
      ? await supabase.from("announcement_templates").update(row).eq("id", id).select("id")
      : await supabase
          .from("announcement_templates")
          .insert({ ...row, community_id: communityId })
          .select("id");
    if (error?.code === "23505") return { ok: false, message: duplicateMessages.announcementTemplate };
    if (error) fail("guardar el aviso rápido", error);
    // * Sin filas: ya no existe o RLS no lo deja (el perfil o el módulo cambiaron).
    return data.length ? { ok: true } : { ok: false, message: "El aviso rápido ya no existe." };
  },

  async deleteAnnouncementTemplate(id) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("announcement_templates").delete().eq("id", id).select("id");
    if (error) fail("borrar el aviso rápido", error);
    return data.length ? { ok: true } : { ok: false, message: "El aviso rápido ya no existe." };
  },
};
