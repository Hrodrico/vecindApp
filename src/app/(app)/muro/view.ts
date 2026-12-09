import { site } from "@/lib/site";
import { formatMoment } from "@/lib/datetime";
import { stripRichText } from "@/lib/rich-text";
import { excerpt, shortName } from "@/lib/wall";
import { can } from "@/lib/roles";
import { DEFAULT_BOOTH_TERM, roleLabel, type BoothTerm } from "@/lib/booth-terms";
import type { Resident, UpcomingEvent, WallAuthor, WallPost, WallTag } from "@/types/content";
import type { AuthorLineProps } from "@/components/wall/AuthorLine";
import type { UpcomingEventItem } from "@/components/wall/UpcomingEventCard";
import type { WallPostItem } from "@/components/wall/WallPostCard";
import type { WallPostTileItem } from "@/components/wall/WallPostTile";

/** Convierte las publicaciones del muro en lo que muestran los componentes. */

/** Ruta de una foto del muro: la sirve src/app/(app)/muro/fotos/[id] con la sesión del usuario. */
export const wallPhotoSrc = (id: string) => `/muro/fotos/${id}`;
/** Su miniatura (grilla del muro y tiras de miniaturas). */
export const wallThumbSrc = (id: string) => `/muro/fotos/${id}/miniatura`;

function author(person: WallAuthor, iso: string | undefined, now: Date, term: BoothTerm): AuthorLineProps {
  return {
    // * Sin nombre completo ni casa: en el muro basta con saber quién es y con qué perfil escribe.
    name: shortName(person.name),
    roleLabel: roleLabel(person.role, term),
    dateLabel: iso ? formatMoment(new Date(iso), now, site.locale, site.timeZone) : "Borrador",
  };
}

export function wallPostItems(
  posts: WallPost[],
  tags: WallTag[],
  viewer: Resident,
  now: Date,
  term: BoothTerm = DEFAULT_BOOTH_TERM,
): WallPostItem[] {
  const moderator = can(viewer.role, "wall:moderate");
  return posts.map((post) => ({
    id: post.id,
    title: post.title,
    body: post.body,
    tagLabel: tags.find((tag) => tag.id === post.tagId)?.name,
    author: author(post.author, post.publishedAt, now, term),
    photos: post.photos.map((photo, index) => ({
      id: photo.id,
      src: wallPhotoSrc(photo.id),
      thumbSrc: wallThumbSrc(photo.id),
      alt: `Foto ${index + 1} de ${post.photos.length}: ${post.title}`,
      // * Privadas (se leen con la sesión) y ya comprimidas en el celular.
      unoptimized: true,
    })),
    likeCount: post.likeCount,
    likedByMe: post.likedByMe,
    comments: post.comments.map((comment) => ({
      id: comment.id,
      author: author(comment.author, comment.createdAt, now, term),
      body: comment.body,
      canDelete: moderator || comment.author.id === viewer.id,
    })),
    canDelete: moderator || post.author.id === viewer.id,
    canManagePhotos: moderator || (post.author.id === viewer.id && can(viewer.role, "wall:publish")),
    editHref: post.author.id === viewer.id && can(viewer.role, "wall:publish") ? wallPostEditHref(post.id) : undefined,
  }));
}

/** Página de una publicación completa. */
export const wallPostHref = (id: string) => `/muro/${id}`;
export const wallPostEditHref = (id: string) => `/muro/${id}/editar`;

/** Tarjetas compactas de la grilla del muro. */
export function wallPostTileItems(posts: WallPost[], tags: WallTag[], now: Date): WallPostTileItem[] {
  return posts.map((post) => {
    const [first] = post.photos;
    // * El extracto va sin las marcas de formato (*negrita*…): en la tarjeta se ve texto plano.
    const summary = excerpt(stripRichText(post.body), site.wall.excerptLength);
    return {
      id: post.id,
      href: wallPostHref(post.id),
      title: post.title,
      excerpt: summary.text,
      truncated: summary.truncated,
      tagLabel: tags.find((tag) => tag.id === post.tagId)?.name,
      dateLabel: post.publishedAt
        ? formatMoment(new Date(post.publishedAt), now, site.locale, site.timeZone)
        : "Borrador",
      cover: first ? { src: wallThumbSrc(first.id), alt: `Foto de ${post.title}`, unoptimized: true } : undefined,
      photoCount: post.photos.length,
      likeCount: post.likeCount,
      likedByMe: post.likedByMe,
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
