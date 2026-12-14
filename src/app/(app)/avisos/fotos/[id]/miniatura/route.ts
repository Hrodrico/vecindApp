import { getAnnouncementPhoto } from "@/lib/data";
import { photoResponse } from "@/lib/photo-response";

/** Miniatura de una foto de un aviso (listado e inicio). */
export async function GET(_request: Request, { params }: RouteContext<"/avisos/fotos/[id]/miniatura">) {
  const { id } = await params;
  return photoResponse(await getAnnouncementPhoto(id, true));
}
