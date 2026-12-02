/**
 * * Contra qué corren los E2E:
 * * - demo (por defecto): datos en memoria, todo el set, en celular y escritorio.
 * * - supabase (E2E_BACKEND=supabase): Supabase local con el seed, solo los tests @critico, en celular.
 * *   Prueba lo que el modo demo no ve: consultas reales, RLS, Storage, funciones y el login con código.
 * ! Puertos distintos: así un servidor demo que ya esté corriendo no se reutiliza por error.
 */
export const backend: "demo" | "supabase" = process.env.E2E_BACKEND === "supabase" ? "supabase" : "demo";

export const PORT = backend === "supabase" ? 3101 : 3100;
export const BASE_URL = `http://localhost:${PORT}`;

/** Mailpit de Supabase local: recibe los correos con el código de ingreso. */
export const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

/** Tag de los flujos críticos: los únicos que corren contra Supabase (el CI no se alarga de más). */
export const CRITICAL = "@critico";
