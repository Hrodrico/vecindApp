import { getMaintenancePhoto } from "@/lib/data";

/**
 * Fotos de mantención desde el propio dominio, con la sesión de quien las pide: la fila se lee con
 * RLS (solo si puede ver la solicitud) y luego el archivo del bucket privado.
 */
export async function GET(_request: Request, { params }: RouteContext<"/solicitudes/mantencion/fotos/[id]">) {
  const { id } = await params;
  const photo = await getMaintenancePhoto(id);
  if (!photo) return new Response("No encontrada", { status: 404 });
  return new Response(photo.bytes.slice().buffer, {
    headers: {
      "Content-Type": photo.type,
      // * Una foto no cambia (cada una tiene su id): se guarda en el navegador, nunca en cachés compartidas.
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
