import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseEnv } from "./env";

/**
 * * Renueva la sesión de Supabase: el token vencido se cambia por uno nuevo y queda en las cookies de la petición
 * * (para este render) y de la respuesta (para el navegador). Lo llama src/proxy.ts en cada petición, así que este
 * * archivo no importa nada más del proveedor.
 */
export async function refreshSession(request: NextRequest): Promise<NextResponse> {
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
