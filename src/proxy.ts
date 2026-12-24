import { NextResponse, type NextRequest } from "next/server";
import { demoMode } from "@/lib/demo-mode";
import { refreshSession } from "@/lib/providers/supabase/session-refresh";

/**
 * * Renueva la sesión en cada petición: los Server Components no pueden escribir cookies, así que el token vencido se
 * * cambia aquí antes de renderizar.
 * ! No protege rutas: eso lo hace getSession() (lib/session.ts) en cada página y Server Action.
 */
export async function proxy(request: NextRequest) {
  return demoMode ? NextResponse.next() : refreshSession(request);
}

export const config = {
  // * Sin archivos estáticos, imágenes ni íconos: no necesitan sesión.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest|robots.txt|sw.js|api/push|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)",
  ],
};
