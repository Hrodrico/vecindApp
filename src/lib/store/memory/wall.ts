import { BLOCKED_MESSAGE } from "@/lib/residents";
import type { WallPost } from "@/types/content";
import type { WallStore } from "@/lib/store/types";
import type { StoredPost } from "./state-types";
import { storedPhoto, photoVersion, notifyPeople } from "./helpers";
import { config } from "./demo-data";
import { store } from "./state";

/** Agrega a una publicación sus me gusta y comentarios. */
function withActivity(post: StoredPost, viewerId: string): WallPost {
  const likes = [...store.wall.likes].filter((key) => key.startsWith(`${post.id}:`));
  return {
    ...post,
    likeCount: likes.length,
    likedByMe: likes.includes(`${post.id}:${viewerId}`),
    comments: store.wall.comments
      .filter((comment) => comment.postId === post.id)
      .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt)),
  };
}

/** Muro y próximo evento. */
export const wallStore: WallStore = {
  async getWallTags() {
    return store.wall.tags.toSorted((a, b) => a.name.localeCompare(b.name, config.locale));
  },

  async createWallTag(name) {
    store.wall.tags.push({ id: crypto.randomUUID(), name, active: true });
  },

  async updateWallTag(id, changes) {
    const tag = store.wall.tags.find((t) => t.id === id);
    if (tag) Object.assign(tag, changes);
  },

  async deleteWallTag(id) {
    store.wall.tags = store.wall.tags.filter((t) => t.id !== id);
    for (const post of store.wall.posts) if (post.tagId === id) post.tagId = undefined;
  },

  async getWallTagUsage() {
    const usage: Record<string, number> = {};
    for (const post of store.wall.posts) if (post.tagId) usage[post.tagId] = (usage[post.tagId] ?? 0) + 1;
    return usage;
  },

  async getWallPosts({ tagId, offset, limit, viewerId }) {
    const published = store.wall.posts
      .filter((post) => post.publishedAt && (tagId === undefined || post.tagId === tagId))
      .toSorted((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
    return {
      posts: published.slice(offset, offset + limit).map((post) => withActivity(post, viewerId)),
      total: published.length,
    };
  },

  async getWallPost(postId, viewerId) {
    const post = store.wall.posts.find((p) => p.id === postId && p.publishedAt);
    return post ? withActivity(post, viewerId) : null;
  },

  async createWallPost(input, writer, notify = true) {
    const id = crypto.randomUUID();
    store.wall.posts.push({ ...input, id, author: writer.author, photos: [], notify });
    return id;
  },

  async addWallPhoto(postId, photo) {
    const post = store.wall.posts.find((p) => p.id === postId);
    if (!post) throw new Error("La publicación no existe.");
    const id = crypto.randomUUID();
    store.wall.photos.set(id, { postId, ...storedPhoto(photo) });
    post.photos.push({ id, width: photo.width, height: photo.height, sortOrder: photo.sortOrder });
    post.photos.sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async updateWallPost(postId, input) {
    const post = store.wall.posts.find((p) => p.id === postId);
    if (!post) throw new Error("La publicación no existe.");
    Object.assign(post, { title: input.title, body: input.body, tagId: input.tagId });
  },

  async publishWallPost(postId) {
    const post = store.wall.posts.find((p) => p.id === postId);
    if (!post || post.publishedAt) return;
    post.publishedAt = new Date().toISOString();
    // * Como notify_wall_post(): a todos, salvo quien publica, quien silenció el muro y la caseta si no ve el muro.
    const booth = store.enabledToggles.includes("conciergeWall");
    if (post.notify !== false)
      notifyPeople(
        store.people
          .filter((p) => p.active && !store.wallMuted.includes(p.id) && (booth || p.role !== "concierge"))
          .map((p) => p.id),
        { kind: "wall-post", postId, title: post.title, authorName: post.author.name },
        post.author.id,
      );
  },

  async getWallPostAuthorId(postId) {
    return store.wall.posts.find((p) => p.id === postId)?.author.id ?? null;
  },

  async getWallCommentAuthorId(commentId) {
    return store.wall.comments.find((c) => c.id === commentId)?.author.id ?? null;
  },

  async deleteWallPost(postId) {
    store.wall.posts = store.wall.posts.filter((p) => p.id !== postId);
    store.wall.comments = store.wall.comments.filter((c) => c.postId !== postId);
    for (const [id, photo] of store.wall.photos) if (photo.postId === postId) store.wall.photos.delete(id);
    for (const key of store.wall.likes) if (key.startsWith(`${postId}:`)) store.wall.likes.delete(key);
  },

  async deleteWallPhotos(photoIds) {
    for (const photoId of photoIds) {
      const photo = store.wall.photos.get(photoId);
      if (!photo) continue;
      store.wall.photos.delete(photoId);
      const post = store.wall.posts.find((p) => p.id === photo.postId);
      if (post) post.photos = post.photos.filter((p) => p.id !== photoId);
    }
  },

  async reorderWallPhotos(postId, photoIds) {
    const post = store.wall.posts.find((p) => p.id === postId);
    if (!post) throw new Error("La publicación no existe.");
    post.photos = photoIds.map((id, sortOrder) => {
      const photo = post.photos.find((p) => p.id === id);
      if (!photo) throw new Error("La foto no es de esta publicación.");
      return { ...photo, sortOrder };
    });
  },

  async getWallPhoto(photoId, thumb) {
    const photo = store.wall.photos.get(photoId);
    return photo ? photoVersion(photo, thumb) : null;
  },

  async setWallLike(postId, personId, liked) {
    if (liked && store.blocked.includes(personId)) throw new Error(BLOCKED_MESSAGE);
    const key = `${postId}:${personId}`;
    if (liked) store.wall.likes.add(key);
    else store.wall.likes.delete(key);
  },

  async addWallComment(postId, body, writer) {
    if (store.blocked.includes(writer.author.id)) throw new Error(BLOCKED_MESSAGE);
    store.wall.comments.push({
      id: crypto.randomUUID(),
      postId,
      author: writer.author,
      body,
      createdAt: new Date().toISOString(),
    });
  },

  async deleteWallComment(commentId) {
    store.wall.comments = store.wall.comments.filter((c) => c.id !== commentId);
  },

  async getUpcomingEvents() {
    return store.wall.upcoming.toSorted((a, b) => a.startsAt.localeCompare(b.startsAt));
  },

  async createUpcomingEvent(input) {
    store.wall.upcoming.push({ ...input, id: crypto.randomUUID() });
  },

  async deleteUpcomingEvent(id) {
    store.wall.upcoming = store.wall.upcoming.filter((e) => e.id !== id);
  },

  async getWallNotifications(personId) {
    return !store.wallMuted.includes(personId);
  },

  async setWallNotifications(personId, enabled) {
    store.wallMuted = store.wallMuted.filter((id) => id !== personId);
    if (!enabled) store.wallMuted.push(personId);
    return { ok: true };
  },
};
