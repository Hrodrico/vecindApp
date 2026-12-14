import { getAnnouncement, getAnnouncementDocument } from "@/lib/data";
import { getSession, getVisibleModules } from "@/lib/session";
import { announcementViewer } from "../../view";

/** El PDF de un aviso, solo para quien puede ver el aviso. Se descarga: nunca se abre dentro de la app. */
export async function GET(_request: Request, { params }: RouteContext<"/avisos/documento/[id]">) {
  const [{ id }, session, modules] = await Promise.all([params, getSession(), getVisibleModules()]);
  const visible = modules.announcements && (await getAnnouncement(id, announcementViewer(session, new Date())));
  const document = visible ? await getAnnouncementDocument(id) : null;
  if (!document) return new Response("No encontrado", { status: 404 });
  return new Response(document.bytes.slice().buffer, {
    headers: {
      "Content-Type": "application/pdf",
      // * filename* (RFC 5987): el nombre puede llevar tildes y ñ.
      "Content-Disposition": `attachment; filename="aviso.pdf"; filename*=UTF-8''${encodeURIComponent(document.name)}`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
