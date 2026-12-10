import { getPetPhoto } from "@/lib/data";
import { photoResponse } from "@/lib/photo-response";

/**
 * Fotos de las mascotas desde el propio dominio, con la sesión de quien las pide: la fila se lee con RLS (solo si
 * puede ver la mascota) y luego el archivo del bucket privado.
 */
export async function GET(_request: Request, { params }: RouteContext<"/mascotas/fotos/[id]">) {
  const { id } = await params;
  return photoResponse(await getPetPhoto(id));
}
