import type { ImageAsset } from "@/types/content";
import { ImageGallery } from "@/components/ui/ImageGallery";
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
  photos: ImageAsset[];
  likeCount: number;
  likedByMe: boolean;
  comments: WallCommentItem[];
  /** Su autor o la moderación (comité y administración). */
  canDelete: boolean;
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
};

const smallButton =
  "min-h-11 rounded-full px-3 text-sm font-semibold text-muted underline transition hover:text-foreground disabled:opacity-50";

/** Publicación del muro: texto, fotos, me gusta y comentarios. */
export function WallPostCard({ post, headingLevel = 2, commentMaxLength, likeAction, commentAction, deleteCommentAction, deletePostAction }: Props) {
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

      {post.body && <p className="whitespace-pre-line">{post.body}</p>}

      {post.photos.length > 0 && <ImageGallery images={post.photos} label={post.title} />}

      <div className="flex items-center gap-2 border-t border-border pt-2">
        <LikeButton postId={post.id} count={post.likeCount} liked={post.likedByMe} action={likeAction} />
        <span className="inline-flex items-center gap-2 px-3 text-sm text-muted">
          <CommentIcon className="h-5 w-5" aria-hidden />
          {post.comments.length === 1 ? "1 comentario" : `${post.comments.length} comentarios`}
        </span>
        {post.canDelete && (
          <details className="ml-auto">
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
              <p className="mt-1 whitespace-pre-line">{comment.body}</p>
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
