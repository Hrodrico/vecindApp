"use server";

import { refresh } from "next/cache";
import { setIndicatorFavorite } from "@/lib/data";
import { isFavoriteKey } from "@/lib/indicators";
import type { ActionResult } from "@/components/ui/action-result";
import { loadIndicators } from "./load";
import { favoriteCatalog, indicatorSections } from "./view";

/**
 * * Marca o quita un indicador de los favoritos del inicio. Solo uno que la persona ve ahora (la clave sale del
 * * catálogo del servidor, no del formulario) y hasta el máximo, que la base vuelve a revisar.
 */
export async function toggleIndicatorFavoriteAction(_state: ActionResult, formData: FormData): Promise<ActionResult> {
  const key = formData.get("key");
  const favorite = formData.get("favorite") === "1";
  if (!isFavoriteKey(key)) return { status: "error", message: "Ese indicador no existe." };
  const { resident, loaded } = await loadIndicators();
  if (!loaded) return { status: "error", message: "Los indicadores no están disponibles." };
  const item = favoriteCatalog(indicatorSections(loaded.data, loaded.ctx)).get(key);
  // * Quitar uno que ya no ve (un módulo apagado) igual se permite: así no queda pegado en su lista.
  if (!item && favorite) return { status: "error", message: "Ese indicador ya no está disponible." };
  const result = await setIndicatorFavorite(resident.id, key, favorite);
  if (!result.ok) return { status: "error", message: result.message };
  refresh();
  const title = item?.title ?? "Indicador";
  return { status: "success", message: favorite ? `${title} agregado a tu inicio.` : `${title} quitado de tu inicio.` };
}
