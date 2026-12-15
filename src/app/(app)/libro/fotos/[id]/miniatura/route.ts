import { getLogbookPhoto } from "@/lib/data";
import { photoResponse } from "@/lib/photo-response";
import { canSeeLogbookPhotos } from "../../../photo-access";

/** Miniatura de una foto del libro (la galería del registro). */
export async function GET(_request: Request, { params }: RouteContext<"/libro/fotos/[id]/miniatura">) {
  const { id } = await params;
  return photoResponse((await canSeeLogbookPhotos()) ? await getLogbookPhoto(id, true) : null);
}
