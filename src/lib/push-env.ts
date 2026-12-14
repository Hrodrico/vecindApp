import { demoMode } from "@/lib/demo-mode";

/** Claves de los avisos al celular (VAPID). Sin ellas, o en modo demo, la app no los ofrece ni los envía. */
export function pushKeys(): { publicKey: string; privateKey: string } | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  return !demoMode && publicKey && privateKey ? { publicKey, privateKey } : null;
}
