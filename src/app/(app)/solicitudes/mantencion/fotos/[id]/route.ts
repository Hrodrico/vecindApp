import { getMaintenancePhoto } from "@/lib/data";
import { photoResponse } from "@/lib/photo-response";

/**
 * Fotos de mantención desde el propio dominio, con la sesión de quien las pide: la fila se lee con
 * RLS (solo si puede ver la solicitud) y luego el archivo del bucket privado.
 */
export async function GET(_request: Request, { params }: RouteContext<"/solicitudes/mantencion/fotos/[id]">) {
  const { id } = await params;
  return photoResponse(await getMaintenancePhoto(id));
}
