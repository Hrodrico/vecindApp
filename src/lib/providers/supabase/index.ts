import type { Provider } from "@/lib/provider-types";
import { supabaseAuth } from "./auth";
import { supabaseStore } from "./store";
import { supabaseSystem } from "./system";

/** Supabase: Postgres con RLS, Auth y Storage. Todo lo que sabe de Supabase vive en esta carpeta. */
export const supabaseProvider: Provider = { store: supabaseStore, system: supabaseSystem, auth: supabaseAuth };
