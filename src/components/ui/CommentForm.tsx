"use client";

import { useActionState } from "react";
import type { ActionResult } from "./action-result";
import { FormMessage } from "./FormMessage";
import { ClearableInput } from "./ClearableInput";

type Props = {
  /** Id único en la página (asocia la etiqueta con el campo). */
  id: string;
  /** Campos ocultos que viajan con el texto (ej: `{ postId }`). */
  fields: Record<string, string>;
  maxLength: number;
  /** Server Action que recibe `fields` y `body`. */
  action: (state: ActionResult, formData: FormData) => Promise<ActionResult>;
  label?: string;
  placeholder?: string;
  submitLabel?: string;
};

/** Un mensaje corto que se publica al tiro: comentarios del muro, preguntas de mantención. */
export function CommentForm({
  id,
  fields,
  maxLength,
  action,
  label = "Escribe un comentario",
  placeholder = "Escribe un comentario…",
  submitLabel = "Comentar",
}: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });

  return (
    <form action={formAction} className="space-y-2">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className="flex gap-2">
        <ClearableInput
          id={id}
          name="body"
          wrapperClassName="min-w-0 flex-1"
          required
          maxLength={maxLength}
          placeholder={placeholder}
          autoComplete="off"
          className="h-11 w-full rounded-full border border-border bg-background px-4 text-base"
        />
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 shrink-0 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition active:scale-95 disabled:opacity-50 motion-reduce:active:scale-100"
        >
          {submitLabel}
        </button>
      </div>
      <FormMessage state={state} small />
    </form>
  );
}
