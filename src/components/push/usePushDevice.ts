"use client";

import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import type { ActionResult } from "@/components/ui/action-result";
import { notify } from "@/components/ui/notify";

/**
 * Qué puede hacer este navegador: `install`, iPhone o iPad con la app sin instalar (Apple solo permite avisos en la
 * app agregada a la pantalla de inicio); `blocked`, la persona rechazó el permiso y solo lo cambia en los ajustes.
 */
export type PushSupport = "unknown" | "unsupported" | "install" | "blocked" | "ready";

export type EnablePush = (device: unknown) => Promise<ActionResult>;

function readSupport(): PushSupport {
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)
    return Notification.permission === "denied" ? "blocked" : "ready";
  // * El iPad se presenta como Mac: se reconoce por la pantalla táctil.
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios && !matchMedia("(display-mode: standalone)").matches ? "install" : "unsupported";
}

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** La clave pública como la pide el navegador. */
function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const raw = atob(key.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

/** La primera vez, el navegador se registra con Google, Apple o Mozilla: suele ser inmediato, pero puede tardar. */
const SUBSCRIBE_TIMEOUT_MS = 60_000;

function withTimeout<T>(task: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("El navegador no respondió.")), SUBSCRIBE_TIMEOUT_MS);
    task.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

async function subscribeDevice(publicKey: string): Promise<PushSubscription> {
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  const registration = await navigator.serviceWorker.ready;
  // * Una suscripción anterior puede ser de otra clave o haber vencido: se parte de cero.
  await (await registration.pushManager.getSubscription())?.unsubscribe();
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
}

/**
 * Avisos en este dispositivo. `enabled`: el servidor los tiene activos para esta persona aquí; además se revisa que
 * el navegador conserve la suscripción (se pierde al borrar los datos del sitio o quitar el permiso).
 */
export function usePushDevice({
  publicKey,
  enabled,
  enableAction,
  disableAction,
}: {
  publicKey: string;
  enabled: boolean;
  enableAction: EnablePush;
  disableAction: () => Promise<ActionResult>;
}) {
  const support = useSyncExternalStore(subscribe, readSupport, (): PushSupport => "unknown");
  const [lost, setLost] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!enabled || support !== "ready") return;
    let current = true;
    void navigator.serviceWorker
      .getRegistration("/")
      .then((registration) => registration?.pushManager.getSubscription())
      .then((subscription) => current && setLost(!subscription));
    return () => {
      current = false;
    };
  }, [enabled, support]);

  function report(result: ActionResult) {
    if (result.status === "success") notify.success(result.message);
    else if (result.status === "error") notify.error(result.message);
  }

  const enable = () =>
    startTransition(async () => {
      // ! El permiso se pide primero y por el toque de la persona: Safari lo rechaza si hay una espera antes.
      const permission = await Notification.requestPermission();
      listeners.forEach((listener) => listener());
      if (permission !== "granted") return;
      try {
        const subscription = await withTimeout(subscribeDevice(publicKey));
        report(await enableAction(subscription.toJSON()));
        setLost(false);
      } catch {
        notify.error("No se pudieron activar los avisos. Revisa tu conexión e inténtalo de nuevo.");
      }
    });

  const disable = () =>
    startTransition(async () => {
      // * Primero el servidor, que es quien los envía; si el navegador falla, igual dejan de llegar.
      report(await disableAction());
      const registration = await navigator.serviceWorker.getRegistration("/");
      await (await registration?.pushManager.getSubscription())?.unsubscribe();
    });

  return { support, active: enabled && !lost && support === "ready", pending, enable, disable };
}
