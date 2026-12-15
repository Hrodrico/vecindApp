import { getVisibleModules } from "@/lib/session";

/** Quien lee el libro, con el módulo encendido (`visibleModules()`; con Supabase, RLS lo repite). */
export async function canSeeLogbookPhotos(): Promise<boolean> {
  return (await getVisibleModules()).logbook;
}
