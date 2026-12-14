import { after } from "next/server";
import { sendPush } from "@/lib/push-send";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** Una mascota perdida avisa a todo el condominio en una sola llamada. */
const MAX_IDS = 2000;

/**
 * * La llama la base (dispatch_push(), con pg_net) al crear notificaciones que van al celular. Responde de inmediato
 * * y envía después, para que la base no espere.
 * ! Exige `Authorization: Bearer <PUSH_SECRET>`, el mismo valor que push_secret en Vault; sin él, no hace nada.
 */
export async function POST(request: Request) {
  const secret = process.env.PUSH_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "No autorizado." }, { status: 401 });
  }
  const body: unknown = await request.json().catch(() => null);
  const ids = (body as { ids?: unknown } | null)?.ids;
  if (!Array.isArray(ids) || ids.length > MAX_IDS || !ids.every((id) => typeof id === "string" && UUID.test(id))) {
    return Response.json({ error: "Faltan las notificaciones." }, { status: 400 });
  }
  after(async () => {
    await sendPush(ids).catch((error: unknown) => console.error(error instanceof Error ? error.message : error));
  });
  return Response.json({ accepted: ids.length }, { status: 202 });
}
