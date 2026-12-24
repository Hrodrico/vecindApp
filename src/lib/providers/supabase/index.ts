import type { Provider } from "@/lib/provider-types";
import { supabaseStore } from "./store";

/** Supabase: Postgres con RLS, Auth y Storage. Todo lo que sabe de Supabase vive en esta carpeta. */
export const supabaseProvider: Provider = { store: supabaseStore };
