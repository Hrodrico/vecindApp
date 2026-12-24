import type { AuthProvider } from "@/lib/auth-types";
import type { Provider } from "@/lib/provider-types";
import { memoryStore, memorySystem } from "@/lib/store/memory";

const unavailable = async (): Promise<never> => {
  throw new Error("El modo demo no tiene cuentas: revisa `demoMode` antes de usar el ingreso.");
};

/** Sin cuentas: se entra eligiendo un perfil (lib/session.ts). Las pantallas no llegan a llamarlo en el modo demo. */
const memoryAuth: AuthProvider = {
  requestCode: unavailable,
  verifyCode: unavailable,
  signOut: unavailable,
  getSessionLevel: unavailable,
  isSessionVerified: unavailable,
  startPasskeySignIn: unavailable,
  finishPasskeySignIn: unavailable,
  startPasskeyRegistration: unavailable,
  finishPasskeyRegistration: unavailable,
  listPasskeys: unavailable,
  deletePasskey: unavailable,
  getTotpFactorId: unavailable,
  startTotp: unavailable,
  verifyTotp: unavailable,
  removeTotp: unavailable,
};

/** Modo demo y tests: todo en memoria, sin cuentas. */
export const memoryProvider: Provider = { store: memoryStore, system: memorySystem, auth: memoryAuth };
