"use client";

import { Alert } from "@/components/ui/Alert";
import type { WallRules } from "@/types/site";
import { ActionMenu, type MenuAction } from "@/components/ui/ActionMenu";
import { AddPhotosForm } from "@/components/ui/AddPhotosForm";
import { PhotoOrderForm } from "./PhotoOrderForm";
import { RemovePhotosForm } from "./RemovePhotosForm";
import type { FormState } from "./types";
import type { ResultAction } from "@/components/ui/action-result";

type Photo = { id: string; src: string; alt: string };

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
  deletePhotosAction?: ResultAction;
  /** Recibe `postId` y `photo`. */
  addPhotoAction?: (formData: FormData) => Promise<FormState>;
  /** Recibe `postId` y cada `photoId` en el orden nuevo. */
  reorderPhotosAction?: (state: FormState, formData: FormData) => Promise<FormState>;
};

const primaryButton =
  "min-h-11 w-full rounded-full bg-primary px-4 font-semibold text-primary-foreground transition duration-200 not-disabled:hover:-translate-y-0.5 not-disabled:hover:shadow-lg not-disabled:active:translate-y-0 not-disabled:active:scale-[0.97] not-disabled:active:shadow-none motion-reduce:transform-none not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground";

/** Menú ⋮ de una publicación (ActionMenu): editar, agregar, ordenar o quitar fotos y borrarla, según el perfil. */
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
  const remaining = photoRules ? photoRules.maxPhotosPerPost - photos.length : 0;
  const actions: MenuAction[] = [];
  if (editHref) actions.push({ id: "edit", label: "Editar", href: editHref });
  if (canManagePhotos && addPhotoAction && photoRules && remaining > 0) {
    actions.push({
      id: "add-photos",
      label: "Agregar fotos",
      panel: (
        <AddPhotosForm
          fields={{ postId }}
          remaining={remaining}
          rules={photoRules}
          target="esta publicación"
          action={addPhotoAction}
        />
      ),
    });
  }
  if (canManagePhotos && reorderPhotosAction && photos.length > 1) {
    actions.push({
      id: "order-photos",
      label: "Ordenar fotos",
      // * Si cambian las fotos (se agregó o quitó una), el orden parte de nuevo.
      panel: (
        <PhotoOrderForm
          key={photos
            .map((photo) => photo.id)
            .toSorted()
            .join()}
          postId={postId}
          photos={photos}
          action={reorderPhotosAction}
        />
      ),
    });
  }
  if (canManagePhotos && deletePhotosAction && photos.length > 0) {
    actions.push({
      id: "remove-photos",
      label: "Quitar fotos",
      destructive: true,
      panel: <RemovePhotosForm postId={postId} photos={photos} action={deletePhotosAction} />,
    });
  }
  if (canDelete) {
    actions.push({
      id: "delete",
      label: "Borrar publicación",
      destructive: true,
      panel: (
        <form action={deletePostAction} className="space-y-3">
          <input type="hidden" name="id" value={postId} />
          <Alert severity="warning">
            <p className="font-semibold">¿Borrar la publicación?</p>
            <p className="mt-0.5">Se borrará con sus fotos, me gusta y comentarios. No se puede deshacer.</p>
          </Alert>
          <button type="submit" className={primaryButton}>
            Sí, borrar
          </button>
        </form>
      ),
    });
  }

  return <ActionMenu label={`Opciones de la publicación "${postTitle}"`} actions={actions} />;
}
