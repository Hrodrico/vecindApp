import { downloadPhoto, photoFiles, removePhotoFiles, storePhoto } from "@/lib/photo-files";
import { supabaseFiles } from "../files";
import { createSupabaseClient } from "../server";
import { changeError, fail } from "../errors";
import type { WallAuthor, WallComment, WallPost } from "@/types/content";
import type { Database } from "@/types/database";
import type { WallStore } from "@/lib/store/types";
import { config, communityId, iso } from "./shared";

const WALL_BUCKET = "wall";

type AuthorRow = {
  author_id: string | null;
  author_name: string;
  author_role: Database["public"]["Enums"]["app_role"];
  author_unit_label: string | null;
};

const toAuthor = (row: AuthorRow): WallAuthor => ({
  id: row.author_id ?? "",
  name: row.author_name,
  role: row.author_role,
  unitLabel: row.author_unit_label ?? undefined,
});

const POST_COLUMNS =
  "id, author_id, author_name, author_role, author_unit_label, title, body, tag_id, published_at, " +
  "wall_photos(id, width, height, sort_order), " +
  "wall_comments(id, post_id, author_id, author_name, author_role, author_unit_label, body, created_at)";

type PostRow = AuthorRow & {
  id: string;
  title: string;
  body: string;
  tag_id: string | null;
  published_at: string;
  wall_photos: { id: string; width: number; height: number; sort_order: number }[];
  wall_comments: (AuthorRow & { id: string; post_id: string; body: string; created_at: string })[];
};

/** Agrega a las publicaciones sus me gusta (cuántos y si le gustan a quien mira). */
async function withLikes(
  supabase: Awaited<ReturnType<typeof createSupabaseClient>>,
  posts: PostRow[],
  viewerId: string,
): Promise<WallPost[]> {
  const ids = posts.map((post) => post.id);
  const { data: likes, error } = ids.length
    ? await supabase.from("wall_likes").select("post_id, person_id").in("post_id", ids)
    : { data: [], error: null };
  if (error) fail("leer los me gusta", error);
  return posts.map((post) => ({
    id: post.id,
    author: toAuthor(post),
    title: post.title,
    body: post.body,
    tagId: post.tag_id ?? undefined,
    publishedAt: iso(post.published_at),
    photos: post.wall_photos
      .toSorted((a, b) => a.sort_order - b.sort_order)
      .map(({ id, width, height, sort_order }) => ({ id, width, height, sortOrder: sort_order })),
    likeCount: likes.filter((like) => like.post_id === post.id).length,
    likedByMe: likes.some((like) => like.post_id === post.id && like.person_id === viewerId),
    comments: post.wall_comments
      .map((c): WallComment => ({
        id: c.id,
        postId: c.post_id,
        author: toAuthor(c),
        body: c.body,
        createdAt: iso(c.created_at),
      }))
      .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt)),
  }));
}

/** Muro y próximo evento. */
export const wallStore: WallStore = {
  async getWallTags() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("wall_tags").select("id, name, active").eq("community_id", communityId);
    if (error) fail("leer las etiquetas", error);
    return data.toSorted((a, b) => a.name.localeCompare(b.name, config.locale));
  },

  async createWallTag(name) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("wall_tags").insert({ community_id: communityId, name });
    if (error) fail("crear la etiqueta", error);
  },

  async updateWallTag(id, changes) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("wall_tags").update(changes).eq("id", id);
    if (error) fail("cambiar la etiqueta", error);
  },

  // * Las publicaciones que la usaban quedan sin etiqueta (on delete set null en la base).
  async deleteWallTag(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("wall_tags").delete().eq("id", id);
    if (error) fail("eliminar la etiqueta", error);
  },

  async getWallTagUsage() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("wall_posts")
      .select("tag_id")
      .eq("community_id", communityId)
      .not("tag_id", "is", null);
    if (error) fail("contar las publicaciones por etiqueta", error);
    const usage: Record<string, number> = {};
    for (const { tag_id } of data) if (tag_id) usage[tag_id] = (usage[tag_id] ?? 0) + 1;
    return usage;
  },

  async getWallPosts({ tagId, offset, limit, viewerId }) {
    const supabase = await createSupabaseClient();
    let query = supabase
      .from("wall_posts")
      .select(POST_COLUMNS, { count: "exact" })
      .eq("community_id", communityId)
      .not("published_at", "is", null)
      .order("published_at", { ascending: false })
      .range(offset, offset + limit - 1);
    if (tagId) query = query.eq("tag_id", tagId);
    const { data, error, count } = await query.overrideTypes<PostRow[], { merge: false }>();
    if (error) fail("leer el muro", error);
    return { posts: await withLikes(supabase, data, viewerId), total: count ?? data.length };
  },

  async getWallPost(postId, viewerId) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("wall_posts")
      .select(POST_COLUMNS)
      .eq("id", postId)
      .not("published_at", "is", null)
      .overrideTypes<PostRow[], { merge: false }>();
    // * Un id que no es uuid da error: se trata como "no existe".
    if (error || data.length === 0) return null;
    const [post] = await withLikes(supabase, data, viewerId);
    return post;
  },

  // * El autor lo completa la base con la sesión (set_wall_author): estos valores se reemplazan.
  async createWallPost(input, writer, notify = true) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("wall_posts")
      .insert({
        community_id: communityId,
        title: input.title,
        body: input.body,
        notify,
        tag_id: input.tagId ?? null,
        author_unit_id: writer.unitId ?? null,
        author_name: writer.author.name,
        author_role: writer.author.role,
      })
      .select("id")
      .single();
    if (error) fail("crear la publicación", error);
    return data.id;
  },

  async updateWallPost(postId, input) {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("wall_posts")
      .update({ title: input.title, body: input.body, tag_id: input.tagId ?? null })
      .eq("id", postId)
      .select("id");
    if (error) fail("editar la publicación", error);
    // * RLS no da error si no es su autor: simplemente no actualiza ninguna fila.
    if (!data.length) throw new Error("No se pudo editar la publicación: no existe o no eres su autor.");
  },

  async addWallPhoto(postId, photo) {
    const supabase = await createSupabaseClient();
    await storePhoto(supabaseFiles(supabase), WALL_BUCKET, postId, photo, ({ path, thumbPath }) =>
      supabase.from("wall_photos").insert({
        community_id: communityId,
        post_id: postId,
        storage_path: path,
        thumb_path: thumbPath,
        width: photo.width,
        height: photo.height,
        sort_order: photo.sortOrder,
      }),
    );
  },

  async publishWallPost(postId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase
      .from("wall_posts")
      .update({ published_at: new Date().toISOString() })
      .eq("id", postId);
    if (error) fail("publicar", error);
  },

  async getWallPostAuthorId(postId) {
    const supabase = await createSupabaseClient();
    const { data } = await supabase.from("wall_posts").select("author_id").eq("id", postId).maybeSingle();
    return data ? (data.author_id ?? "") : null;
  },

  async getWallCommentAuthorId(commentId) {
    const supabase = await createSupabaseClient();
    const { data } = await supabase.from("wall_comments").select("author_id").eq("id", commentId).maybeSingle();
    return data ? (data.author_id ?? "") : null;
  },

  async deleteWallPost(postId) {
    const supabase = await createSupabaseClient();
    const { data: photos } = await supabase
      .from("wall_photos")
      .select("storage_path, thumb_path")
      .eq("post_id", postId);
    // * Primero la publicación (sus fotos se van en cascada) y después los archivos: si RLS no la deja borrar,
    // * las fotos siguen intactas.
    const { data, error } = await supabase.from("wall_posts").delete().eq("id", postId).select("id");
    if (error) fail("borrar la publicación", error);
    if (data.length) await removePhotoFiles(supabaseFiles(supabase), WALL_BUCKET, photoFiles(photos ?? []));
  },

  async deleteWallPhotos(photoIds) {
    const supabase = await createSupabaseClient();
    // * Primero el registro: si RLS no lo permite no borra nada y el archivo queda intacto.
    const { data, error } = await supabase
      .from("wall_photos")
      .delete()
      .in("id", photoIds)
      .select("storage_path, thumb_path");
    if (error) fail("borrar la foto", error);
    if (!data.length) throw new Error("No se pudo borrar la foto: no existe o no tienes permiso.");
    await removePhotoFiles(supabaseFiles(supabase), WALL_BUCKET, photoFiles(data));
  },

  async reorderWallPhotos(postId, photoIds) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("reorder_wall_photos", { p_post_id: postId, p_photo_ids: photoIds });
    if (error) fail("ordenar las fotos", error);
  },

  async getWallPhoto(photoId, thumb) {
    const supabase = await createSupabaseClient();
    const { data: photo } = await supabase
      .from("wall_photos")
      .select("storage_path, thumb_path")
      .eq("id", photoId)
      .maybeSingle();
    return photo ? downloadPhoto(supabaseFiles(supabase), WALL_BUCKET, photo, thumb) : null;
  },

  async setWallLike(postId, personId, liked) {
    const supabase = await createSupabaseClient();
    const { error } = liked
      ? await supabase
          .from("wall_likes")
          .upsert(
            { community_id: communityId, post_id: postId, person_id: personId },
            { onConflict: "post_id,person_id", ignoreDuplicates: true },
          )
      : await supabase.from("wall_likes").delete().eq("post_id", postId).eq("person_id", personId);
    if (error) fail("guardar el me gusta", error);
  },

  async addWallComment(postId, body, writer) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("wall_comments").insert({
      community_id: communityId,
      post_id: postId,
      body,
      author_unit_id: writer.unitId ?? null,
      author_name: writer.author.name,
      author_role: writer.author.role,
    });
    if (error) fail("guardar el comentario", error);
  },

  async deleteWallComment(commentId) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("wall_comments").delete().eq("id", commentId);
    if (error) fail("borrar el comentario", error);
  },

  async getUpcomingEvents() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase
      .from("upcoming_events")
      .select("id, title, starts_at, location, link_url, note")
      .eq("community_id", communityId)
      .order("starts_at");
    if (error) fail("leer los próximos eventos", error);
    return data.map((event) => ({
      id: event.id,
      title: event.title,
      startsAt: iso(event.starts_at),
      location: event.location ?? undefined,
      linkUrl: event.link_url ?? undefined,
      note: event.note ?? undefined,
    }));
  },

  async createUpcomingEvent(input) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("upcoming_events").insert({
      community_id: communityId,
      title: input.title,
      starts_at: input.startsAt,
      location: input.location ?? null,
      link_url: input.linkUrl ?? null,
      note: input.note ?? null,
    });
    if (error) fail("guardar el evento", error);
  },

  async deleteUpcomingEvent(id) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.from("upcoming_events").delete().eq("id", id);
    if (error) fail("borrar el evento", error);
  },

  async getWallNotifications() {
    const supabase = await createSupabaseClient();
    const { data, error } = await supabase.from("notification_settings").select("wall").maybeSingle();
    if (error) fail("leer tus avisos", error);
    return data?.wall ?? true;
  },

  async setWallNotifications(_personId, enabled) {
    const supabase = await createSupabaseClient();
    const { error } = await supabase.rpc("set_own_wall_notifications", { p_enabled: enabled });
    return error ? changeError("guardar tus avisos", error) : { ok: true };
  },
};
