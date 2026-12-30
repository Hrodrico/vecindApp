import type { ImageAsset } from "@/types/content";
import type { WallRules } from "@/types/site";
import { ImageGallery } from "@/components/ui/ImageGallery";
import { RichText } from "@/components/ui/RichText";
import { CommentIcon } from "@/components/ui/icons";
import { AuthorLine, type AuthorLineProps } from "./AuthorLine";
import { CommentForm } from "@/components/ui/CommentForm";
import { LikeButton } from "./LikeButton";
import { WallPostMenu } from "./WallPostMenu";
import type { FormState } from "./types";
import { ActionForm } from "@/components/ui/ActionForm";
import type { ResultAction } from "@/components/ui/action-result";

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
  /** Agregar, quitar y ordenar fotos: su autor (si aún publica) o la moderación. */
  canManagePhotos: boolean;
  /** Página para editarla: solo su autor (la moderación borra, pero no escribe a nombre de otro). */
  editHref?: string;
};

type Props = {
  post: WallPostItem;
  /** 1 en la página de la publicación (es su título principal); 2 dentro de una lista. */
  headingLevel?: 1 | 2;
  commentMaxLength: number;
  /** Sin estas dos (cuenta bloqueada), no da me gusta ni comenta: solo lee. */
  likeAction?: (formData: FormData) => Promise<void>;
  commentAction?: (state: FormState, formData: FormData) => Promise<FormState>;
  /** Por qué no puede comentar ni reaccionar, en vez del formulario. */
  mutedReason?: string;
  /** Reciben `id`. */
  deleteCommentAction: ResultAction;
  deletePostAction: (formData: FormData) => Promise<void>;
  /** Recibe `postId` y un `photoId` por cada foto. Sin ella, no se ofrece quitar fotos. */
  deletePhotosAction?: ResultAction;
  /** Recibe `postId` y cada `photoId` en el orden nuevo. Sin ella, no se ofrece ordenar fotos. */
  reorderPhotosAction?: (state: FormState, formData: FormData) => Promise<FormState>;
  /** Recibe `postId` y `photo`. Sin ella (o sin `photoRules`), no se ofrece agregar fotos. */
  addPhotoAction?: (formData: FormData) => Promise<FormState>;
  photoRules?: WallRules;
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
  mutedReason,
  deleteCommentAction,
  deletePostAction,
  deletePhotosAction,
  reorderPhotosAction,
  addPhotoAction,
  photoRules,
}: Props) {
  const titleId = `post-${post.id}`;
  const Heading = headingLevel === 1 ? "h1" : "h2";

  return (
    <article
      aria-labelledby={titleId}
      // * `wrap-anywhere`: una palabra muy larga (título, texto o comentario) se corta y no se sale de la ficha.
      className="relative space-y-3 rounded-3xl border border-border bg-background p-4 wrap-anywhere sm:p-5"
    >
      <header className="space-y-1 pr-10">
        <AuthorLine {...post.author} />
        <Heading
          id={titleId}
          className={headingLevel === 1 ? "text-2xl font-bold tracking-tight" : "text-lg font-semibold"}
        >
          {post.title}
        </Heading>
        {post.tagLabel && (
          <p className="inline-block rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">
            {post.tagLabel}
          </p>
        )}
      </header>

      <WallPostMenu
        postId={post.id}
        postTitle={post.title}
        photos={post.photos}
        editHref={post.editHref}
        canDelete={post.canDelete}
        canManagePhotos={post.canManagePhotos}
        photoRules={photoRules}
        deletePostAction={deletePostAction}
        deletePhotosAction={deletePhotosAction}
        addPhotoAction={addPhotoAction}
        reorderPhotosAction={reorderPhotosAction}
      />

      {post.body && <RichText text={post.body} className="max-w-prose" />}

      {post.photos.length > 0 && <ImageGallery images={post.photos} label={post.title} className="max-w-3xl" />}

      <div className="flex items-center gap-2 border-t border-border pt-2">
        <LikeButton postId={post.id} count={post.likeCount} liked={post.likedByMe} action={likeAction} />
        <span className="inline-flex min-h-11 items-center gap-2 px-3 text-sm font-medium">
          <CommentIcon className="h-5 w-5" aria-hidden />
          {post.comments.length === 1 ? "1 comentario" : `${post.comments.length} comentarios`}
        </span>
      </div>

      {post.comments.length > 0 && (
        <ul aria-label="Comentarios" className="space-y-3">
          {post.comments.map((comment) => (
            <li key={comment.id} className="rounded-2xl bg-surface p-3">
              <AuthorLine {...comment.author} />
              <RichText text={comment.body} className="mt-1" />
              {comment.canDelete && (
                <ActionForm action={deleteCommentAction}>
                  <input type="hidden" name="id" value={comment.id} />
                  <button
                    type="submit"
                    aria-label={`Borrar el comentario de ${comment.author.name}`}
                    className={smallButton}
                  >
                    Borrar
                  </button>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      )}

      {commentAction && (
        <CommentForm
          id={`comment-${post.id}`}
          fields={{ postId: post.id }}
          maxLength={commentMaxLength}
          action={commentAction}
        />
      )}
      {mutedReason && <p className="text-sm text-muted">{mutedReason}</p>}
    </article>
  );
}
