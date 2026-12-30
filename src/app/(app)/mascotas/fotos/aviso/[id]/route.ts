import { getPetReportPhoto } from "@/lib/data";
import { photoResponse } from "@/lib/photo-response";
import { can } from "@/lib/roles";
import { getSession } from "@/lib/session";

/** La foto de un aviso de un vecino: solo el personal (con Supabase, RLS otra vez). Quien la sube no la vuelve a ver. */
export async function GET(_request: Request, { params }: RouteContext<"/mascotas/fotos/aviso/[id]">) {
  const [{ id }, { resident }] = await Promise.all([params, getSession()]);
  return photoResponse(can(resident, "pets:report-any") ? await getPetReportPhoto(id) : null);
}
