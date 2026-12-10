"use client";

import Image from "next/image";
import { useActionState, useRef, useState } from "react";
import { FormMessage } from "@/components/ui/FormMessage";
import { ChevronDownIcon, ChevronUpIcon } from "@/components/ui/icons";
import { useReorderAnimation } from "@/components/ui/useReorderAnimation";
import type { FormState } from "./types";

type Photo = { id: string; src: string; thumbSrc?: string; alt: string };

type Props = {
  postId: string;
  /** En el orden actual. */
  photos: Photo[];
  /** Recibe `postId` y cada `photoId` en el orden nuevo. */
  action: (state: FormState, formData: FormData) => Promise<FormState>;
};

const arrowButton =
  "flex h-11 w-11 items-center justify-center rounded-full border border-muted/70 bg-background transition hover:bg-surface disabled:opacity-30";

/**
 * Cambia el orden de las fotos con flechas (subir y bajar), ej: se subieron desordenadas y se quiere
 * el orden en que pasó el evento. Con flechas y no arrastrando: funciona igual con el dedo, el
 * teclado y el lector de pantalla.
 */
export function PhotoOrderForm({ postId, photos, action }: Props) {
  const [order, setOrder] = useState(() => photos.map((photo) => photo.id));
  const [moved, setMoved] = useState("");
  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  const byId = new Map(photos.map((photo) => [photo.id, photo]));
  const changed = order.join() !== photos.map((photo) => photo.id).join();
  // * La foto que se movió se desliza a su lugar y queda resaltada un momento.
  const listRef = useRef<HTMLOListElement>(null);
  const movedId = useRef<string | null>(null);
  useReorderAnimation(listRef, () => movedId.current);

  function move(index: number, delta: -1 | 1) {
    const next = [...order];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    movedId.current = order[index];
    setOrder(next);
    setMoved(`Foto movida a la posición ${index + delta + 1} de ${next.length}.`);
  }

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="postId" value={postId} />
      <p>Sube o baja cada foto; la primera es la portada en el muro.</p>
      <ol ref={listRef} aria-label="Orden de las fotos" className="space-y-2">
        {order.map((id, index) => {
          const photo = byId.get(id);
          if (!photo) return null;
          return (
            <li key={id} data-reorder-key={id} className="flex items-center gap-3 rounded-xl bg-background p-2">
              <input type="hidden" name="photoId" value={id} />
              <span className="relative block h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-surface">
                <Image
                  src={photo.thumbSrc ?? photo.src}
                  alt={photo.alt}
                  fill
                  sizes="80px"
                  unoptimized
                  className="object-cover"
                />
              </span>
              <span className="flex-1 font-semibold">{index === 0 ? "1 · Portada" : index + 1}</span>
              {/* * Foto y posición a la izquierda; las flechas al final de la fila, como en toda lista que se ordena. */}
              <button
                type="button"
                onClick={() => move(index, -1)}
                disabled={index === 0 || pending}
                aria-label={`Subir la foto de la posición ${index + 1}`}
                className={arrowButton}
              >
                <ChevronUpIcon className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => move(index, 1)}
                disabled={index === order.length - 1 || pending}
                aria-label={`Bajar la foto de la posición ${index + 1}`}
                className={arrowButton}
              >
                <ChevronDownIcon className="h-5 w-5" />
              </button>
            </li>
          );
        })}
      </ol>
      <p aria-live="polite" className="sr-only">
        {moved}
      </p>
      {/* * "Orden guardado" se oculta al volver a mover una foto; un error queda hasta corregirlo. */}
      <FormMessage state={state.status === "error" || !changed ? state : { status: "idle" }} />
      <button
        type="submit"
        disabled={!changed || pending}
        className="min-h-11 w-full rounded-full bg-primary px-4 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none"
      >
        {pending ? "Guardando…" : "Guardar orden"}
      </button>
    </form>
  );
}
