"use client";

import Link from "next/link";
import { useActionState } from "react";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import type { FormState } from "./types";
import { TextField } from "@/components/ui/FormField";
import { Select } from "@/components/ui/Select";

type Option = { value: string; label: string };

type Props = {
  post: { id: string; title: string; body: string; tagId?: string };
  /** Etiquetas que se pueden elegir (las activas y la que ya tiene). */
  tags: Option[];
  maxTitle: number;
  maxBody: number;
  /** Recibe `id`, `title`, `body` y `tagId`; si todo va bien, vuelve a la publicación. */
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  cancelHref: string;
};

const fieldClass = "w-full rounded-xl border border-border bg-background px-3 text-base";
const labelClass = "mb-1 block text-sm font-semibold";

/** Edita el título, el texto y la etiqueta de una publicación del muro (las fotos no cambian). */
export function WallPostEditForm({ post, tags, maxTitle, maxBody, action, cancelHref }: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="id" value={post.id} />
      {/* * Igual que la publicación nueva: título y etiqueta en una fila en computador. */}
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <TextField
          id="edit-title"
          label="Título"
          clearLabel="Borrar el título"
          name="title"
          required
          maxLength={maxTitle}
          defaultValue={post.title}
        />
        <div>
          <label htmlFor="edit-tag" className={labelClass}>
            Etiqueta <span className="font-normal text-muted">(opcional)</span>
          </label>
          <Select id="edit-tag" name="tagId" defaultValue={post.tagId ?? ""} className={`${fieldClass} h-12`}>
            <option value="">Sin etiqueta</option>
            {tags.map((tag) => (
              <option key={tag.value} value={tag.value}>
                {tag.label}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <RichTextEditor
        id="edit-body"
        name="body"
        rows={12}
        maxLength={maxBody}
        defaultValue={post.body}
        label={
          <>
            Texto <span className="font-normal text-muted">(opcional)</span>
          </>
        }
      />

      <div aria-live="polite">
        {state.status === "error" && (
          <p role="alert" className="rounded-2xl border border-danger p-3 text-sm font-semibold text-danger">
            {state.message}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 rounded-full bg-primary px-6 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:opacity-50 motion-reduce:transform-none"
        >
          {pending ? "Guardando…" : "Guardar cambios"}
        </button>
        <Link
          href={cancelHref}
          className="inline-flex min-h-11 items-center px-3 text-sm font-semibold text-muted underline"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}
