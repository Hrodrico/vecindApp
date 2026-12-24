import "server-only";
import { demoMode } from "@/lib/demo-mode";
import type { Provider } from "@/lib/provider-types";
import { memoryProvider } from "@/lib/providers/memory";
import { supabaseProvider } from "@/lib/providers/supabase";

/**
 * * Único lugar que elige el proveedor: en memoria en el modo demo (y en los tests) y Supabase en lo demás. El resto de
 * * la app usa los contratos (`Provider`) y no sabe cuál es: ESLint no deja importar uno directo.
 */
export const provider: Provider = demoMode ? memoryProvider : supabaseProvider;
