"use client";

import { useActionState } from "react";
import type { FormState } from "./types";
import { FormMessage } from "@/components/ui/FormMessage";
import { InlineField } from "@/components/ui/FormField";
import { EmptyState } from "@/components/ui/EmptyState";
import { WallIcon } from "@/components/ui/icons";

export type TagManagerItem = {
  id: string;
  name: string;
  active: boolean;
  /** Publicaciones que la usan. */
  postCount: number;
};

/** Qué se hace con una etiqueta en `manageAction`. */
export type TagIntent = "create" | "rename" | "activate" | "deactivate" | "delete";

type Props = {
  tags: TagManagerItem[];
  maxLength: number;
  /** Recibe `intent` y, según la intención, `id` y `name`. */
  manageAction: (state: FormState, formData: FormData) => Promise<FormState>;
};

const intent = {
  create: "create",
  rename: "rename",
  activate: "activate",
  deactivate: "deactivate",
  delete: "delete",
} as const satisfies Record<TagIntent, TagIntent>;

const fieldClass = "h-12 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-base";
const primaryButton =
  "min-h-11 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50 transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none motion-reduce:transform-none not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground";
const secondaryButton =
  "inline-flex min-h-11 cursor-pointer list-none items-center rounded-full border border-border px-4 text-sm font-semibold disabled:opacity-50 [&::-webkit-details-marker]:hidden transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none motion-reduce:transform-none not-disabled:hover:border-accent not-disabled:hover:bg-accent/15";

const posts = (count: number) => (count === 1 ? "1 publicación" : `${count} publicaciones`);

/**
 * Mantenedor de etiquetas del muro (Navidad, Fiestas Patrias, Avisos…): crear, renombrar, activar o
 * desactivar y eliminar. Desactivar es lo recomendado para dejar de usar una: no toca lo publicado.
 */
export function TagManager({ tags, maxLength, manageAction }: Props) {
  // * Un solo estado para todas las acciones: el mensaje de la última queda arriba de la lista.
  const [state, formAction, pending] = useActionState(manageAction, { status: "idle" });

  return (
    <div className="space-y-6">
      <form action={formAction} className="space-y-3 rounded-3xl bg-surface p-4 sm:p-6">
        <input type="hidden" name="intent" value={intent.create} />
        <label htmlFor="tag-new" className="block text-sm font-semibold">
          Nueva etiqueta
        </label>
        <InlineField
          id="tag-new"
          clearLabel="Borrar el nombre"
          name="name"
          required
          maxLength={maxLength}
          placeholder="Ej: Navidad"
          inputClassName={fieldClass}
        >
          <button type="submit" disabled={pending} className={`${primaryButton} shrink-0`}>
            Crear
          </button>
        </InlineField>
      </form>

      <FormMessage state={state} variant="boxed" />

      {tags.length === 0 ? (
        <EmptyState
          size="compact"
          icon={<WallIcon />}
          title="Aún no hay etiquetas"
          description="Crea una para ordenar las publicaciones (ej: Navidad, Avisos)."
        />
      ) : (
        <ul aria-label="Etiquetas" className="divide-y divide-border rounded-2xl border border-border bg-background">
          {tags.map((tag) => (
            <li key={tag.id} data-active={tag.active} className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`font-semibold ${tag.active ? "" : "text-muted"}`}>{tag.name}</span>
                <span className="rounded-full border border-border px-2 py-0.5 text-xs font-semibold">
                  {tag.active ? "Activa" : "Desactivada"}
                </span>
                <span className="text-sm text-muted">{posts(tag.postCount)}</span>
              </div>

              <div className="flex flex-wrap items-start gap-2">
                <details className="w-full sm:w-auto">
                  <summary aria-label={`Editar el nombre de ${tag.name}`} className={secondaryButton}>
                    Editar
                  </summary>
                  <form action={formAction} className="mt-2">
                    <input type="hidden" name="id" value={tag.id} />
                    <input type="hidden" name="intent" value={intent.rename} />
                    <label htmlFor={`tag-${tag.id}`} className="sr-only">
                      Nuevo nombre de {tag.name}
                    </label>
                    <InlineField
                      id={`tag-${tag.id}`}
                      clearLabel="Borrar el nombre"
                      name="name"
                      required
                      maxLength={maxLength}
                      defaultValue={tag.name}
                      inputClassName={fieldClass}
                    >
                      <button type="submit" disabled={pending} className={`${primaryButton} shrink-0`}>
                        Guardar
                      </button>
                    </InlineField>
                  </form>
                </details>

                <form action={formAction}>
                  <input type="hidden" name="id" value={tag.id} />
                  <input type="hidden" name="intent" value={tag.active ? intent.deactivate : intent.activate} />
                  <button
                    type="submit"
                    disabled={pending}
                    aria-label={`${tag.active ? "Desactivar" : "Activar"} la etiqueta ${tag.name}`}
                    className={secondaryButton}
                  >
                    {tag.active ? "Desactivar" : "Activar"}
                  </button>
                </form>

                <details className="w-full sm:w-auto">
                  <summary aria-label={`Eliminar la etiqueta ${tag.name}`} className={secondaryButton}>
                    Eliminar…
                  </summary>
                  <form
                    action={formAction}
                    className="mt-2 space-y-2 rounded-2xl border border-accent bg-accent/20 p-3 text-sm"
                  >
                    <input type="hidden" name="id" value={tag.id} />
                    <input type="hidden" name="intent" value={intent.delete} />
                    <p>
                      {tag.postCount === 0
                        ? "Ninguna publicación la usa."
                        : tag.postCount === 1
                          ? "La publicación que la usa quedará sin etiqueta."
                          : `Las ${tag.postCount} publicaciones que la usan quedarán sin etiqueta.`}{" "}
                      Si solo quieres dejar de usarla, desactívala.
                    </p>
                    <button type="submit" disabled={pending} className={`${primaryButton} w-full`}>
                      Eliminar etiqueta
                    </button>
                  </form>
                </details>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
