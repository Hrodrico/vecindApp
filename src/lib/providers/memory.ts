import type { Provider } from "@/lib/provider-types";
import { memoryStore, memorySystem } from "@/lib/store/memory";

/** Modo demo y tests: todo en memoria, sin cuentas. */
export const memoryProvider: Provider = { store: memoryStore, system: memorySystem };
