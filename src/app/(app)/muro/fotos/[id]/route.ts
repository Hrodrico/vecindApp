import { getWallPhoto } from "@/lib/data";

/**
 * Fotos del muro desde el propio dominio. Con Supabase se leen con la sesión de quien las pide
 * (RLS del bucket privado): sin sesión o de otro condominio, no existen.
 */
export async function GET(_request: Request, { params }: RouteContext<"/muro/fotos/[id]">) {
  const { id } = await params;
  const photo = await getWallPhoto(id);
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
