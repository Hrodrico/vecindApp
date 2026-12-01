"use client";

import { useActionState } from "react";
import type { FormState } from "./types";

type Props = {
  postId: string;
  maxLength: number;
  /** Server Action que recibe `postId` y `body`. */
  action: (state: FormState, formData: FormData) => Promise<FormState>;
};

/** Comentario nuevo: se publica al tiro (la moderación es después). */
export function CommentForm({ postId, maxLength, action }: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="postId" value={postId} />
      <label htmlFor={`comment-${postId}`} className="sr-only">
        Escribe un comentario
      </label>
      <div className="flex gap-2">
        <input
          id={`comment-${postId}`}
          name="body"
          required
          maxLength={maxLength}
          placeholder="Escribe un comentario…"
          autoComplete="off"
          className="h-11 min-w-0 flex-1 rounded-full border border-border bg-background px-4 text-base"
        />
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 shrink-0 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition active:scale-95 motion-reduce:active:scale-100 disabled:opacity-50"
        >
          Comentar
        </button>
      </div>
      {state.status === "error" && (
        <p role="alert" className="text-sm font-semibold">
          {state.message}
        </p>
      )}
    </form>
  );
}
