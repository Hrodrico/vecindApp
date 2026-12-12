import { getParcelPhoto } from "@/lib/data";
import { photoResponse } from "@/lib/photo-response";
import { getSession } from "@/lib/session";
import { parcelViewer } from "../../../view";

/** Miniatura de la foto de una encomienda (la tarjeta); sin miniatura, la foto principal. */
export async function GET(_request: Request, { params }: RouteContext<"/encomiendas/fotos/[id]/miniatura">) {
  const { id } = await params;
  return photoResponse(await getParcelPhoto(id, parcelViewer(await getSession()), true));
}
