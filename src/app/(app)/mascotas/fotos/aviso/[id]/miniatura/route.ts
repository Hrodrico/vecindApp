import { getPetReportPhoto } from "@/lib/data";
import { photoResponse } from "@/lib/photo-response";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";

/** Miniatura de la foto de un aviso de un vecino. */
export async function GET(_request: Request, { params }: RouteContext<"/mascotas/fotos/aviso/[id]/miniatura">) {
  const [{ id }, { resident }] = await Promise.all([params, getSession()]);
  return photoResponse(can(resident, "pets:report-any") ? await getPetReportPhoto(id, true) : null);
}
