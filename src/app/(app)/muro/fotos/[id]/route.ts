import { getWallPhoto } from "@/lib/data";
import { photoResponse } from "@/lib/photo-response";

/**
 * Fotos del muro desde el propio dominio. Con Supabase se leen con la sesión de quien las pide
 * (RLS del bucket privado): sin sesión o de otro condominio, no existen.
 */
export async function GET(_request: Request, { params }: RouteContext<"/muro/fotos/[id]">) {
  const { id } = await params;
  return photoResponse(await getWallPhoto(id));
}
