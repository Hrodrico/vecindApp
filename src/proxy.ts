import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { demoMode } from "@/lib/demo-mode";
import { supabaseEnv } from "@/lib/providers/supabase/env";

/**
 * * Renueva la sesión de Supabase en cada petición: los Server Components no pueden escribir
 * * cookies, así que el token vencido se cambia aquí antes de renderizar.
 * ! No protege rutas: eso lo hace getSession() (lib/session.ts) en cada página y Server Action.
 */
export async function proxy(request: NextRequest) {
  if (demoMode) return NextResponse.next();

  let response = NextResponse.next({ request });
  const { url, key } = supabaseEnv();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet, headers) => {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [header, value] of Object.entries(headers)) response.headers.set(header, value);
      },
    },
  });
  // ! Nada entre crear el cliente y getClaims(): es lo que renueva el token si venció.
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  // * Sin archivos estáticos, imágenes ni íconos: no necesitan sesión.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest|robots.txt|sw.js|api/push|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)",
  ],
};
