import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { supabaseEnv } from "./env";

/**
 * Cliente con la clave secreta (service_role): salta RLS.
 * ! Solo para tareas del sistema que no leen datos de vecinos para mostrarlos (hoy, el cron que borra las fotos
 * ! vencidas, los avisos al celular, que leen solo el tipo de aviso y los dispositivos, y la huella de cada conserje,
 * ! que solo llama a funciones de service_role después de verificar la firma: el celular del conserje no tiene
 * ! sesión). Nunca para leer datos con los que una página o una Server Action responde: ahí la privacidad la da RLS
 * ! con la sesión.
 */
export function createSupabaseAdminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("Falta SUPABASE_SECRET_KEY (ver .env.example).");
  const { url } = supabaseEnv();
  return createClient<Database>(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}
