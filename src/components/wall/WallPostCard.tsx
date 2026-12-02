import Image from "next/image";
import Link from "next/link";
import type { ImageAsset } from "@/types/content";
import { ImageGallery } from "@/components/ui/ImageGallery";
import { RichText } from "@/components/ui/RichText";
import { CommentIcon } from "@/components/ui/icons";
import { AuthorLine, type AuthorLineProps } from "./AuthorLine";
import { CommentForm } from "./CommentForm";
import { LikeButton } from "./LikeButton";
import type { FormState } from "./types";

export type WallCommentItem = { id: string; author: AuthorLineProps; body: string; canDelete: boolean };

export type WallPostItem = {
  id: string;
  title: string;
  body: string;
  tagLabel?: string;
  author: AuthorLineProps;
  photos: (ImageAsset & { id: string })[];
  likeCount: number;
  likedByMe: boolean;
  comments: WallCommentItem[];
  /** Su autor o la moderación (comité y administración). */
  canDelete: boolean;
  /** Página para editarla: solo su autor (la moderación borra, pero no escribe a nombre de otro). */
  editHref?: string;
};

type Props = {
  post: WallPostItem;
  /** 1 en la página de la publicación (es su título principal); 2 dentro de una lista. */
  headingLevel?: 1 | 2;
  commentMaxLength: number;
  likeAction: (formData: FormData) => Promise<void>;
  commentAction: (state: FormState, formData: FormData) => Promise<FormState>;
  /** Reciben `id`. */
  deleteCommentAction: (formData: FormData) => Promise<void>;
  deletePostAction: (formData: FormData) => Promise<void>;
  /** Recibe `postId` y `photoId`. Sin ella, no se ofrece quitar fotos. */
  deletePhotoAction?: (formData: FormData) => Promise<void>;
};

const smallButton =
  "min-h-11 rounded-full px-3 text-sm font-semibold text-muted underline transition hover:text-foreground disabled:opacity-50";

/** Publicación del muro: texto, fotos, me gusta y comentarios. */
export function WallPostCard({
  post,
  headingLevel = 2,
  commentMaxLength,
  likeAction,
  commentAction,
  deleteCommentAction,
  deletePostAction,
  deletePhotoAction,
}: Props) {
  const titleId = `post-${post.id}`;
  const Heading = headingLevel === 1 ? "h1" : "h2";

  return (
    <article aria-labelledby={titleId} className="space-y-3 rounded-3xl border border-border bg-background p-4 sm:p-5">
      <header className="space-y-1">
        <AuthorLine {...post.author} />
        <Heading id={titleId} className={headingLevel === 1 ? "text-2xl font-bold tracking-tight" : "text-lg font-semibold"}>
          {post.title}
        </Heading>
        {post.tagLabel && (
          <p className="inline-block rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">
            {post.tagLabel}
          </p>
        )}
      </header>

      {post.body && <RichText text={post.body} />}

      {post.photos.length > 0 && <ImageGallery images={post.photos} label={post.title} />}

      {/* * Ej: una familia pide sacar la foto de su hijo o hija. Lo hacen su autor o la moderación. */}
      {post.canDelete && deletePhotoAction && post.photos.length > 0 && (
        <details>
          <summary className={`${smallButton} inline-flex cursor-pointer list-none items-center [&::-webkit-details-marker]:hidden`}>
            Quitar una foto…
          </summary>
          <div className="mt-2 space-y-3 rounded-2xl border border-accent bg-accent/20 p-3 text-sm">
            <p>Por ejemplo, si una familia pide sacar una foto. La foto se borra para siempre; el resto de la publicación queda igual.</p>
            <ul aria-label="Fotos de la publicación" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {post.photos.map((photo, index) => (
                <li key={photo.id} className="space-y-2">
                  <div className="relative aspect-4/3 overflow-hidden rounded-xl bg-surface">
                    <Image src={photo.src} alt={photo.alt} fill sizes="(min-width: 640px) 200px, 45vw" unoptimized className="object-cover" />
                  </div>
                  <form action={deletePhotoAction}>
                    <input type="hidden" name="postId" value={post.id} />
                    <input type="hidden" name="photoId" value={photo.id} />
                    <button
                      type="submit"
                      aria-label={`Quitar la foto ${index + 1} de ${post.photos.length}`}
                      className="min-h-11 w-full rounded-full bg-primary px-3 font-semibold text-primary-foreground"
                    >
                      Quitar esta foto
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </div>
        </details>
      )}

      <div className="flex items-center gap-2 border-t border-border pt-2">
        <LikeButton postId={post.id} count={post.likeCount} liked={post.likedByMe} action={likeAction} />
        <span className="inline-flex items-center gap-2 px-3 text-sm text-muted">
          <CommentIcon className="h-5 w-5" aria-hidden />
          {post.comments.length === 1 ? "1 comentario" : `${post.comments.length} comentarios`}
        </span>
        {post.editHref && (
          <Link href={post.editHref} aria-label={`Editar la publicación "${post.title}"`} className={`${smallButton} ml-auto inline-flex items-center`}>
            Editar
          </Link>
        )}
        {post.canDelete && (
          <details className={post.editHref ? "" : "ml-auto"}>
            <summary
              aria-label={`Borrar la publicación "${post.title}"`}
              className={`${smallButton} inline-flex cursor-pointer list-none items-center [&::-webkit-details-marker]:hidden`}
            >
              Borrar…
            </summary>
            <form action={deletePostAction} className="mt-2 space-y-2 rounded-2xl border border-accent bg-accent/20 p-3 text-sm">
              <input type="hidden" name="id" value={post.id} />
              <p>Se borrará con sus fotos, me gusta y comentarios. No se puede deshacer.</p>
              <button type="submit" className="min-h-11 w-full rounded-full bg-primary px-4 font-semibold text-primary-foreground">
                Borrar publicación
              </button>
            </form>
          </details>
        )}
      </div>

      {post.comments.length > 0 && (
        <ul aria-label="Comentarios" className="space-y-3">
          {post.comments.map((comment) => (
            <li key={comment.id} className="rounded-2xl bg-surface p-3">
              <AuthorLine {...comment.author} />
              <RichText text={comment.body} className="mt-1" />
              {comment.canDelete && (
                <form action={deleteCommentAction}>
                  <input type="hidden" name="id" value={comment.id} />
                  <button type="submit" aria-label={`Borrar el comentario de ${comment.author.name}`} className={smallButton}>
                    Borrar
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      <CommentForm postId={post.id} maxLength={commentMaxLength} action={commentAction} />
    </article>
  );
}
