import { getPetPhoto } from "@/lib/data";
import { photoResponse } from "@/lib/photo-response";

/** Miniatura de la foto de una mascota (listados); sin miniatura, la foto principal. */
export async function GET(_request: Request, { params }: RouteContext<"/mascotas/fotos/[id]/miniatura">) {
  const { id } = await params;
  return photoResponse(await getPetPhoto(id, true));
}
