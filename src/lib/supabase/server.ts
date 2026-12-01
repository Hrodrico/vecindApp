import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { Database } from "@/types/database";
import { supabaseEnv } from "./env";

/**
 * Cliente de Supabase con la sesión del usuario (cookies): cada consulta pasa por RLS como esa persona.
 * ! Nunca usar aquí la clave secreta: saltaría RLS y la privacidad dependería solo del código.
 */
export async function createSupabaseClient() {
  /**
   * * connection(): la consulta es siempre de la petición. Sin esto, el prefetch parcial la intenta
   * * por adelantado con las cookies y supabase-js revisa el vencimiento del token con Date.now().
   */
  await connection();
  const cookieStore = await cookies();
  const { url, key } = supabaseEnv();
  return createServerClient<Database>(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // * Un Server Component no puede escribir cookies: la sesión la renueva src/proxy.ts.
        }
      },
    },
  });
}
