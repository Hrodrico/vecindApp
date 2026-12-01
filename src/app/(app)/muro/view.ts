import { site } from "@/lib/site";
import { formatMoment } from "@/lib/datetime";
import { excerpt } from "@/lib/wall";
import { can, roleLabels } from "@/lib/roles";
import type { Resident, UpcomingEvent, WallAuthor, WallPost, WallTag } from "@/types/content";
import type { AuthorLineProps } from "@/components/wall/AuthorLine";
import type { UpcomingEventItem } from "@/components/wall/UpcomingEventCard";
import type { WallPostItem } from "@/components/wall/WallPostCard";
import type { WallPostTileItem } from "@/components/wall/WallPostTile";

/** Convierte las publicaciones del muro en lo que muestran los componentes. */

/** Ruta de una foto del muro: la sirve src/app/(app)/muro/fotos/[id] con la sesión del usuario. */
export const wallPhotoSrc = (id: string) => `/muro/fotos/${id}`;

function author(person: WallAuthor, iso: string | undefined, now: Date): AuthorLineProps {
  return {
    name: person.name,
    unitLabel: person.unitLabel,
    roleLabel: roleLabels[person.role],
    dateLabel: iso ? formatMoment(new Date(iso), now, site.locale, site.timeZone) : "Borrador",
  };
}

export function wallPostItems(posts: WallPost[], tags: WallTag[], viewer: Resident, now: Date): WallPostItem[] {
  const moderator = can(viewer.role, "wall:moderate");
  return posts.map((post) => ({
    id: post.id,
    title: post.title,
    body: post.body,
    tagLabel: tags.find((tag) => tag.id === post.tagId)?.name,
    author: author(post.author, post.publishedAt, now),
    photos: post.photos.map((photo, index) => ({
      src: wallPhotoSrc(photo.id),
      alt: `Foto ${index + 1} de ${post.photos.length}: ${post.title}`,
      // * Privadas (se leen con la sesión) y ya comprimidas en el celular.
      unoptimized: true,
    })),
    likeCount: post.likeCount,
    likedByMe: post.likedByMe,
    comments: post.comments.map((comment) => ({
      id: comment.id,
      author: author(comment.author, comment.createdAt, now),
      body: comment.body,
      canDelete: moderator || comment.author.id === viewer.id,
    })),
    canDelete: moderator || post.author.id === viewer.id,
  }));
}

/** Página de una publicación completa. */
export const wallPostHref = (id: string) => `/muro/${id}`;

/** Tarjetas compactas de la grilla del muro. */
export function wallPostTileItems(posts: WallPost[], tags: WallTag[], now: Date): WallPostTileItem[] {
  return posts.map((post) => {
    const [first] = post.photos;
    const summary = excerpt(post.body, site.wall.excerptLength);
    return {
      id: post.id,
      href: wallPostHref(post.id),
      title: post.title,
      excerpt: summary.text,
      truncated: summary.truncated,
      tagLabel: tags.find((tag) => tag.id === post.tagId)?.name,
      dateLabel: post.publishedAt ? formatMoment(new Date(post.publishedAt), now, site.locale, site.timeZone) : "Borrador",
      cover: first ? { src: wallPhotoSrc(first.id), alt: `Foto de ${post.title}`, unoptimized: true } : undefined,
      photoCount: post.photos.length,
      likeCount: post.likeCount,
      commentCount: post.comments.length,
    };
  });
}

export function upcomingEventItem(event: UpcomingEvent, now: Date): UpcomingEventItem {
  const startsAt = new Date(event.startsAt);
  const when = formatMoment(startsAt, now, site.locale, site.timeZone);
  return {
    id: event.id,
    title: event.title,
    // * Sin hora (00:00): solo el día.
    whenLabel: when.endsWith(", 00:00") ? when.slice(0, -7) : when,
    location: event.location,
    linkUrl: event.linkUrl,
    note: event.note,
  };
}
