"use client";

import { startTransition, useOptimistic } from "react";
import { HeartIcon } from "@/components/ui/icons";

type Props = {
  postId: string;
  count: number;
  liked: boolean;
  /** Server Action que recibe `postId` y `liked` ("true" o "false"). */
  action: (formData: FormData) => Promise<void>;
};

/** Me gusta con respuesta inmediata: el número cambia al tocar y el servidor confirma después. */
export function LikeButton({ postId, count, liked, action }: Props) {
  const [state, setOptimistic] = useOptimistic({ count, liked });

  return (
    <form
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
        className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold transition hover:bg-surface active:scale-95 motion-reduce:active:scale-100"
      >
        <HeartIcon className={`h-6 w-6 ${state.liked ? "fill-primary text-primary" : ""}`} />
        {state.count}
      </button>
    </form>
  );
}
