"use client";

import { ActionForm } from "@/components/ui/ActionForm";
import type { ResultAction } from "@/components/ui/action-result";
import { StarIcon } from "@/components/ui/icons";
import { Tooltip } from "@/components/ui/Tooltip";

type Props = {
  /** Clave del indicador: "área:indicador". */
  itemKey: string;
  /** Nombre del indicador, para el botón accesible ("Agregar Reservas por mes a tu inicio"). */
  title: string;
  favorite: boolean;
  action: ResultAction;
};

/**
 * * La estrella de un indicador, arriba a la derecha de su tarjeta: lo agrega a los favoritos del inicio o lo
 * * quita. Rellena con el color de acento si ya es favorito. El máximo lo revisa el servidor y su aviso sale como
 * * notificación.
 */
export function FavoriteButton({ itemKey, title, favorite, action }: Props) {
  const label = favorite ? "Quitar de tu inicio" : "Agregar a tu inicio";
  return (
    <ActionForm action={action} className="-mt-2 -mr-2 shrink-0">
      <input type="hidden" name="key" value={itemKey} />
      <input type="hidden" name="favorite" value={favorite ? "0" : "1"} />
      <Tooltip label={label}>
        <button
          type="submit"
          aria-pressed={favorite}
          aria-label={`${favorite ? "Quitar" : "Agregar"} ${title} ${favorite ? "de" : "a"} tu inicio`}
          className="flex h-11 w-11 items-center justify-center rounded-full text-muted transition hover:bg-primary/12 hover:text-primary disabled:opacity-50 aria-pressed:text-accent-text"
        >
          <StarIcon className="h-5 w-5" fill={favorite ? "currentColor" : "none"} />
        </button>
      </Tooltip>
    </ActionForm>
  );
}
