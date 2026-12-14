import { getAnnouncementPhoto } from "@/lib/data";
import { photoResponse } from "@/lib/photo-response";

/**
 * Fotos de los avisos desde el propio dominio. Con Supabase se leen con la sesión de quien las pide: quien no
 * recibe el aviso tampoco ve sus fotos.
 */
export async function GET(_request: Request, { params }: RouteContext<"/avisos/fotos/[id]">) {
  const { id } = await params;
  return photoResponse(await getAnnouncementPhoto(id));
}
