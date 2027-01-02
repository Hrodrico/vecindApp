import { canManageConcierges } from "@/lib/concierges";
import { getConciergePhoto } from "@/lib/data";
import { photoResponse } from "@/lib/photo-response";
import { getSession } from "@/lib/session";

/**
 * Foto de un conserje desde el propio dominio, con la sesión de quien la pide: la gestión ve cualquiera y los demás,
 * solo la de quien aparece en "En la caseta" (con Supabase lo decide la base). La URL lleva la versión de la foto.
 */
export async function GET(_request: Request, { params }: RouteContext<"/conserjes/fotos/[id]">) {
  const [{ id }, { resident }] = await Promise.all([params, getSession()]);
  return photoResponse(await getConciergePhoto(id, canManageConcierges(resident)));
}
