import Image from "next/image";
import type { ResultAction } from "@/components/ui/action-result";
import { ActionForm } from "@/components/ui/ActionForm";
import { buttonClass } from "@/components/ui/button-styles";

type Props = {
  petId: string;
  photos: { id: string; thumbSrc: string; alt: string }[];
  /** Recibe `petId` y `photoId`. Sin ella, solo se ven. */
  removeAction?: ResultAction;
};

/** Fotos de la ficha, cada una con "Quitar"; la última no se quita (la ficha siempre lleva una). */
export function PetPhotoList({ petId, photos, removeAction }: Props) {
  const canRemove = removeAction && photos.length > 1;
  return (
    <ul aria-label="Fotos de la mascota" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {photos.map((photo, index) => (
        <li key={photo.id} className="space-y-2">
          <span className="relative block aspect-square overflow-hidden rounded-xl bg-surface">
            <Image src={photo.thumbSrc} alt={photo.alt} fill sizes="200px" unoptimized className="object-cover" />
            {index === 0 && photos.length > 1 && (
              <span className="absolute top-2 left-2 rounded-full bg-background px-2 py-0.5 text-xs font-semibold">
                Principal
              </span>
            )}
          </span>
          {canRemove && (
            <ActionForm action={removeAction}>
              <input type="hidden" name="petId" value={petId} />
              <input type="hidden" name="photoId" value={photo.id} />
              <button
                type="submit"
                aria-label={`Quitar ${photo.alt.toLowerCase()}`}
                className={`${buttonClass("danger", "sm")} w-full`}
              >
                Quitar
              </button>
            </ActionForm>
          )}
        </li>
      ))}
    </ul>
  );
}
