"use client";

import { startTransition, useOptimistic } from "react";
import { HeartIcon } from "@/components/ui/icons";

type Props = {
  postId: string;
  count: number;
  liked: boolean;
  /** Server Action que recibe `postId` y `liked` ("true" o "false"). Sin ella (cuenta bloqueada), solo muestra el número. */
  action?: (formData: FormData) => Promise<void>;
  /** Más chico, para la tarjeta de la grilla del muro. */
  compact?: boolean;
};

/**
 * Me gusta con respuesta inmediata: el número cambia al tocar y el servidor confirma después.
 * El corazón va en rojo si la persona ya le dio me gusta.
 */
export function LikeButton({ postId, count, liked, action, compact }: Props) {
  const [state, setOptimistic] = useOptimistic({ count, liked });
  const size = compact ? "h-4 w-4" : "h-5 w-5";
  // * En el detalle dice "3 me gusta", con el mismo formato que "3 comentarios"; en la tarjeta, solo el número.
  const text = (value: number) => (compact ? value : `${value} me gusta`);

  if (!action) {
    return (
      <span className={`inline-flex min-h-11 items-center text-sm ${compact ? "gap-1" : "gap-2 px-3 font-medium"}`}>
        <HeartIcon aria-hidden className={`${size} ${liked ? "fill-danger text-danger" : ""}`} />
        {compact && <span className="sr-only">Me gusta:</span>}
        {text(count)}
      </span>
    );
  }

  return (
    // * relative z-10: en la tarjeta de la grilla queda sobre el enlace que la cubre, así tocarlo no la abre.
    <form
      className="relative z-10"
      action={(formData) => {
        startTransition(async () => {
          setOptimistic({ liked: !state.liked, count: state.count + (state.liked ? -1 : 1) });
          await action(formData);
        });
      }}
    >
      <input type="hidden" name="postId" value={postId} />
      <input type="hidden" name="liked" value={String(!state.liked)} />
      <button
        type="submit"
        aria-pressed={state.liked}
        aria-label={`Me gusta (${state.count})`}
        data-liked={state.liked}
        className={`inline-flex min-h-11 items-center rounded-full text-sm transition hover:bg-surface active:scale-95 motion-reduce:active:scale-100 ${compact ? "-mx-2 -my-3 gap-1 px-2" : "gap-2 px-3 font-medium"}`}
      >
        <HeartIcon className={`${size} ${state.liked ? "fill-danger text-danger" : ""}`} />
        {text(state.count)}
      </button>
    </form>
  );
}
