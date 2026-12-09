import { getMaintenancePhoto } from "@/lib/data";
import { photoResponse } from "@/lib/photo-response";

/** Miniatura de una foto de mantención; las fotos antiguas sin miniatura, la principal. */
export async function GET(_request: Request, { params }: RouteContext<"/solicitudes/mantencion/fotos/[id]/miniatura">) {
  const { id } = await params;
  return photoResponse(await getMaintenancePhoto(id, true));
}
