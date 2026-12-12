import { getParcelPhoto } from "@/lib/data";
import { photoResponse } from "@/lib/photo-response";
import { getSession } from "@/lib/session";
import { parcelViewer } from "../../view";

/**
 * Foto de una encomienda desde el propio dominio, con la sesión de quien la pide: solo el personal y su destinatario
 * (con Supabase lo decide RLS, en la fila y en el archivo).
 */
export async function GET(_request: Request, { params }: RouteContext<"/encomiendas/fotos/[id]">) {
  const { id } = await params;
  return photoResponse(await getParcelPhoto(id, parcelViewer(await getSession())));
}
