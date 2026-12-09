import { getWallPhoto } from "@/lib/data";
import { photoResponse } from "@/lib/photo-response";

/** Miniatura de una foto del muro (grilla y tiras de miniaturas); las fotos antiguas sin miniatura, la principal. */
export async function GET(_request: Request, { params }: RouteContext<"/muro/fotos/[id]/miniatura">) {
  const { id } = await params;
  return photoResponse(await getWallPhoto(id, true));
}
