import { cookies } from "next/headers";
import { signOut } from "@/lib/auth";
import { CONCIERGE_LAST_COOKIE, CONCIERGE_SHIFT_COOKIE } from "@/lib/concierges";
import { deletePushDevice, endConciergeShift, getCurrentMember } from "@/lib/data";
import { PUSH_DEVICE_COOKIE } from "@/lib/push";
import { ACTIVE_UNIT_COOKIE, demoMode, LOGIN_PATH } from "@/lib/session";

/**
 * * Cierra la sesión (el botón del menú de la cuenta). Es una ruta y no una Server Action porque responde con
 * * `Clear-Site-Data: "cache"`: las fotos y páginas de la comunidad quedan guardadas hasta un año en el navegador, y sin
 * * esto seguían ahí para quien use después ese equipo. Solo la caché: el tema y las demás preferencias se conservan.
 */
export async function POST(request: Request) {
  // * Otro sitio no puede cerrarle la sesión a nadie (un navegador antiguo no manda la cabecera; las cookies son Lax).
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new Response(null, { status: 403 });
  if (demoMode) return new Response(null, { status: 303, headers: { Location: "/" } });

  const jar = await cookies();
  const member = await getCurrentMember();
  // * La caseta que cierra sesión entrega también el turno: si no, quedaría abierto a nombre de quien se fue.
  if (member?.resident.role === "concierge" && jar.has(CONCIERGE_SHIFT_COOKIE)) {
    await endConciergeShift();
    jar.delete(CONCIERGE_SHIFT_COOKIE);
    jar.delete(CONCIERGE_LAST_COOKIE);
  }
  // * Este dispositivo deja de recibir sus avisos: lo puede usar otra persona. Si falla, igual se cierra la sesión.
  const pushDevice = jar.get(PUSH_DEVICE_COOKIE)?.value;
  if (pushDevice) {
    await deletePushDevice(pushDevice).catch((error: unknown) => console.error(error));
    jar.delete(PUSH_DEVICE_COOKIE);
  }
  await signOut();
  jar.delete(ACTIVE_UNIT_COOKIE);
  // * 303: el navegador va al ingreso con GET.
  return new Response(null, { status: 303, headers: { Location: LOGIN_PATH, "Clear-Site-Data": '"cache"' } });
}
