import type { AuthProvider } from "@/lib/auth-types";
import type { DataStore } from "@/lib/store/types";
import type { SystemTasks } from "@/lib/system-types";

/**
 * * Lo que la app necesita de un proveedor. Se elige completo (lib/provider.ts), nunca por piezas: los permisos de los
 * * datos y de los archivos dependen de saber quién inició sesión, y eso lo dice el login del mismo proveedor.
 */
export type Provider = {
  /** Datos, con la sesión de quien pide. */
  store: DataStore;
  /** ! Sin sesión y con todos los permisos: solo tareas del sistema (ver `SystemTasks`). */
  system: SystemTasks;
  /** Ingreso y sesión. */
  auth: AuthProvider;
};
