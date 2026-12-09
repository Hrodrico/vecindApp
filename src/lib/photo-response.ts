/** Respuesta de una foto servida desde el propio dominio (muro, mantención), o 404 si no existe o no la puede ver. */
export function photoResponse(photo: { bytes: Uint8Array; type: string } | null): Response {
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
