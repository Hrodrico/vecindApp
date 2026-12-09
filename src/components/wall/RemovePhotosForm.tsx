"use client";

import Image from "next/image";
import { useState } from "react";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { useResultAction } from "@/components/ui/useNotifyResult";

type Photo = { id: string; src: string; thumbSrc?: string; alt: string };

type Props = {
  postId: string;
  photos: Photo[];
  /** Recibe `postId` y un `photoId` por cada foto marcada. */
  action: ResultAction;
};

/** Marca una o varias fotos y las quita de una vez (ej: una familia pide sacar las de su hijo o hija). */
export function RemovePhotosForm({ postId, photos, action }: Props) {
  const [checked, setChecked] = useState<string[]>([]);
  // * Antes del retorno temprano: al quitar la última foto, el formulario desaparece y el aviso igual sale.
  const [, formAction] = useResultAction(action, idle, { errors: true });
  // * Al quitarlas, la publicación se actualiza y las que ya no existen salen de la selección.
  const selected = checked.filter((id) => photos.some((photo) => photo.id === id));

  function toggle(id: string) {
    setChecked((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]));
  }

  if (!photos.length) return <p className="font-semibold">La publicación ya no tiene fotos.</p>;

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="postId" value={postId} />
      <p>Marca las que quieras quitar. Se borran para siempre; el resto de la publicación queda igual.</p>
      <ul aria-label="Fotos de la publicación" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {photos.map((photo, index) => {
          const isChecked = selected.includes(photo.id);
          return (
            <li key={photo.id}>
              <label
                data-checked={isChecked}
                className="block cursor-pointer space-y-2 rounded-xl border-2 border-transparent p-1 transition has-focus-visible:outline-2 has-focus-visible:outline-primary data-[checked=true]:border-primary"
              >
                <span className="relative block aspect-4/3 overflow-hidden rounded-lg bg-surface">
                  <Image
                    src={photo.thumbSrc ?? photo.src}
                    alt={photo.alt}
                    fill
                    sizes="(min-width: 640px) 200px, 45vw"
                    unoptimized
                    className="object-cover"
                  />
                </span>
                <span className="flex min-h-11 items-center gap-2 px-1 font-semibold">
                  <input
                    type="checkbox"
                    name="photoId"
                    value={photo.id}
                    checked={isChecked}
                    onChange={() => toggle(photo.id)}
                    className="h-5 w-5 accent-primary"
                  />
                  Foto {index + 1}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <button
        type="submit"
        disabled={!selected.length}
        className="min-h-11 w-full rounded-full bg-primary px-4 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none"
      >
        {selected.length === 0
          ? "Marca al menos una foto"
          : selected.length === 1
            ? "Quitar 1 foto"
            : `Quitar ${selected.length} fotos`}
      </button>
    </form>
  );
}
