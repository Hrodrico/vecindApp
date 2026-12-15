import { getLogbookPhoto } from "@/lib/data";
import { photoResponse } from "@/lib/photo-response";
import { canSeeLogbookPhotos } from "../../photo-access";

/**
 * Fotos del libro desde el propio dominio. Con Supabase se leen con la sesión de quien las pide (RLS); en el modo
 * demo, la regla se revisa aquí: un vecino nunca las ve.
 */
export async function GET(_request: Request, { params }: RouteContext<"/libro/fotos/[id]">) {
  const { id } = await params;
  return photoResponse((await canSeeLogbookPhotos()) ? await getLogbookPhoto(id) : null);
}
