"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { WallRules } from "@/types/site";
import { CloseIcon, MoreVerticalIcon } from "@/components/ui/icons";
import { AddPhotosForm } from "./AddPhotosForm";
import { PhotoOrderForm } from "./PhotoOrderForm";
import { RemovePhotosForm } from "./RemovePhotosForm";
import type { FormState } from "./types";

type Photo = { id: string; src: string; alt: string };

type Panel = "add-photos" | "order-photos" | "remove-photos" | "delete";

type Props = {
  postId: string;
  postTitle: string;
  photos: Photo[];
  /** Página para editarla (solo su autor). */
  editHref?: string;
  /** Borrar la publicación: su autor o la moderación. */
  canDelete: boolean;
  /** Agregar, quitar y ordenar fotos: su autor (si aún publica) o la moderación. */
  canManagePhotos: boolean;
  /** Sin ellas no se ofrece agregar fotos (no se sabe cuántas caben). */
  photoRules?: WallRules;
  deletePostAction: (formData: FormData) => Promise<void>;
  /** Recibe `postId` y un `photoId` por cada foto. */
  deletePhotosAction?: (formData: FormData) => Promise<void>;
  /** Recibe `postId` y `photo`. */
  addPhotoAction?: (formData: FormData) => Promise<FormState>;
  /** Recibe `postId` y cada `photoId` en el orden nuevo. */
  reorderPhotosAction?: (state: FormState, formData: FormData) => Promise<FormState>;
};

const itemClass = "flex min-h-11 w-full items-center px-4 text-left font-semibold transition hover:bg-surface focus-visible:bg-surface";
const primaryButton = "min-h-11 w-full rounded-full bg-primary px-4 font-semibold text-primary-foreground";

const panelTitles: Record<Panel, string> = {
  "add-photos": "Agregar fotos",
  "order-photos": "Ordenar fotos",
  "remove-photos": "Quitar fotos",
  delete: "Borrar publicación",
};

/**
 * Menú ⋮ de una publicación: editar, agregar, ordenar o quitar fotos y borrarla. Cada opción (salvo Editar,
 * que es otra página) abre su panel a lo ancho de la tarjeta, así nada se descuadra en el celular.
 * El menú se cierra con Esc, al tocar fuera o al elegir.
 */
export function WallPostMenu({
  postId,
  postTitle,
  photos,
  editHref,
  canDelete,
  canManagePhotos,
  photoRules,
  deletePostAction,
  deletePhotosAction,
  addPhotoAction,
  reorderPhotosAction,
}: Props) {
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const menuId = useId();
  const remaining = photoRules ? photoRules.maxPhotosPerPost - photos.length : 0;

  const options: { panel: Panel; show: boolean }[] = [
    { panel: "add-photos", show: canManagePhotos && !!addPhotoAction && remaining > 0 },
    { panel: "order-photos", show: canManagePhotos && !!reorderPhotosAction && photos.length > 1 },
    { panel: "remove-photos", show: canManagePhotos && !!deletePhotosAction && photos.length > 0 },
    { panel: "delete", show: canDelete },
  ];
  const visible = options.filter((option) => option.show);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  // * Al abrir un panel, el foco va a él: quien usa lector de pantalla sabe dónde quedó.
  useEffect(() => {
    if (panel) panelRef.current?.focus();
  }, [panel]);

  if (!editHref && !visible.length) return null;

  function choose(next: Panel) {
    setOpen(false);
    setPanel(next);
  }

  function closePanel() {
    setPanel(null);
    buttonRef.current?.focus();
  }

  return (
    <>
      <div ref={rootRef} className="absolute top-2 right-2">
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={menuId}
          aria-label={`Opciones de la publicación "${postTitle}"`}
          className="flex h-11 w-11 items-center justify-center rounded-full text-muted transition hover:bg-surface hover:text-foreground active:scale-95 motion-reduce:active:scale-100"
        >
          <MoreVerticalIcon className="h-5 w-5" />
        </button>
        <ul
          id={menuId}
          hidden={!open}
          className="absolute top-full right-0 z-20 mt-1 min-w-56 overflow-hidden rounded-2xl border border-border bg-background py-1 shadow-lg"
        >
          {editHref && (
            <li>
              <Link href={editHref} className={itemClass}>
                Editar
              </Link>
            </li>
          )}
          {visible.map((option) => (
            <li key={option.panel}>
              <button type="button" onClick={() => choose(option.panel)} className={itemClass}>
                {panelTitles[option.panel]}
              </button>
            </li>
          ))}
        </ul>
      </div>

      {panel && (
        <section
          ref={panelRef}
          tabIndex={-1}
          aria-label={panelTitles[panel]}
          className="space-y-3 rounded-2xl border border-accent bg-accent/20 p-3 text-sm outline-none"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold">{panelTitles[panel]}</p>
            <button
              type="button"
              onClick={closePanel}
              aria-label="Cerrar"
              className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition hover:bg-surface"
            >
              <CloseIcon className="h-5 w-5" />
            </button>
          </div>

          {panel === "add-photos" && addPhotoAction && photoRules && (
            <AddPhotosForm postId={postId} remaining={remaining} rules={photoRules} action={addPhotoAction} />
          )}

          {panel === "order-photos" && reorderPhotosAction && (
            // * Si cambian las fotos (se agregó o quitó una), el orden parte de nuevo.
            <PhotoOrderForm
              key={photos.map((photo) => photo.id).toSorted().join()}
              postId={postId}
              photos={photos}
              action={reorderPhotosAction}
            />
          )}

          {panel === "remove-photos" && deletePhotosAction && (
            <RemovePhotosForm postId={postId} photos={photos} action={deletePhotosAction} />
          )}

          {panel === "delete" && (
            <form action={deletePostAction} className="space-y-3">
              <input type="hidden" name="id" value={postId} />
              <p>Se borrará con sus fotos, me gusta y comentarios. No se puede deshacer.</p>
              <button type="submit" className={primaryButton}>
                Sí, borrar
              </button>
            </form>
          )}
        </section>
      )}
    </>
  );
}
