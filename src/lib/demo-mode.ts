/**
 * ! Modo demo: entra sin login y guarda los datos en memoria (se pierden al reiniciar).
 * ! - `npm run dev` y los tests: activo, salvo con DEMO_MODE=false (para probar contra Supabase local).
 * ! - Build de producción: solo con DEMO_MODE=true (E2E, vistas previas). Nunca en el sitio real.
 */
export const demoMode =
  process.env.DEMO_MODE === "true" || (process.env.NODE_ENV !== "production" && process.env.DEMO_MODE !== "false");
