import Link from "next/link";
import type { ImageAsset } from "@/types/content";
import { Media } from "@/components/ui/Media";
import { SpotlightCard } from "@/components/ui/SpotlightCard";
import { CommentIcon } from "@/components/ui/icons";
import { LikeButton } from "./LikeButton";

export type WallPostTileItem = {
  id: string;
  /** Página de la publicación completa. */
  href: string;
  title: string;
  /** Extracto del texto (ya recortado a `config.wall.excerptLength`). */
  excerpt: string;
  /** Si el texto quedó cortado: se ofrece "Ver más". */
  truncated: boolean;
  tagLabel?: string;
  dateLabel: string;
  /** Primera foto; sin fotos se muestra el título sobre los colores del tema. */
  cover?: ImageAsset;
  photoCount: number;
  likeCount: number;
  likedByMe: boolean;
  commentCount: number;
};

type Props = {
  item: WallPostTileItem;
  /** Server Action del me gusta: se da desde la tarjeta, sin abrir la publicación. */
  /** Sin ella (cuenta bloqueada), el me gusta solo muestra el número. */
  likeAction?: (formData: FormData) => Promise<void>;
};

/**
 * Tarjeta compacta de una publicación en la grilla del muro. Todas miden lo mismo: cada parte tiene
 * alto fijo (etiqueta, título de 2 líneas, extracto de 3) aunque venga vacía. Al tocarla se abre completa,
 * salvo el corazón, que da el me gusta ahí mismo.
 */
export function WallPostTile({ item, likeAction }: Props) {
  return (
    // * Como las tarjetas de trabajos de noua: sube con sombra y un brillo del color de acento sigue al mouse.
    <SpotlightCard
      as="article"
      className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-border bg-background transition duration-300 focus-within:-translate-y-1 focus-within:border-primary/40 focus-within:shadow-xl focus-within:shadow-primary/15 hover:-translate-y-1 hover:border-primary/40 hover:shadow-xl hover:shadow-primary/15 active:translate-y-0 active:scale-[0.99] active:shadow-md motion-reduce:transform-none motion-reduce:transition-none dark:bg-foreground/5"
    >
      {/* * 16:9 y no 4:3: en celular (una columna) la tarjeta no ocupa toda la pantalla. */}
      <Media
        image={item.cover}
        fallbackLabel={item.title}
        sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
        className="aspect-video shrink-0 transition group-hover:opacity-90"
      />
      {item.photoCount > 1 && (
        <span className="absolute top-3 right-3 rounded-full bg-background/85 px-2 py-0.5 text-xs font-semibold">
          {item.photoCount} fotos
        </span>
      )}
      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="h-6">
          {item.tagLabel && (
            <span className="inline-block rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">
              {item.tagLabel}
            </span>
          )}
        </p>
        <h2 className="line-clamp-2 min-h-12 text-base leading-6 font-semibold group-hover:underline">
          {/* * El enlace cubre toda la tarjeta (::after), pero su nombre accesible es solo el título. */}
          <Link href={item.href} className="after:absolute after:inset-0 focus-visible:outline-none">
            {item.title}
          </Link>
        </h2>
        <p className="line-clamp-3 min-h-15 text-sm leading-5 text-muted">{item.excerpt}</p>
        <div className="mt-auto flex items-center gap-4 pt-2 text-sm text-muted">
          <span>{item.dateLabel}</span>
          <LikeButton postId={item.id} count={item.likeCount} liked={item.likedByMe} action={likeAction} compact />
          <span className="inline-flex items-center gap-1" aria-label={`${item.commentCount} comentarios`}>
            <CommentIcon className="h-4 w-4" /> {item.commentCount}
          </span>
          {item.truncated && (
            <span className="ml-auto font-semibold text-accent-text">
              Ver más <span aria-hidden="true">→</span>
            </span>
          )}
        </div>
      </div>
    </SpotlightCard>
  );
}
