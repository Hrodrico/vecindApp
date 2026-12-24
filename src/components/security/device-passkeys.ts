"use client";

import { useSyncExternalStore } from "react";
import { signalRemovedPasskey, type PasskeyCredential } from "@/lib/webauthn";

/**
 * * Qué passkeys se registraron en este dispositivo. El servidor no lo sabe (una passkey no dice en qué
 * * equipo vive), así que el navegador guarda el id de la que registró. Con eso Mi Perfil marca "Este
 * * dispositivo" y no ofrece agregar otra, que el navegador rechazaría ("ya tiene una passkey").
 * * Guarda también cómo la conoce el gestor de contraseñas, para avisarle si se quita (`forgetDevicePasskey`).
 * ! Una passkey creada antes de este cambio, o sincronizada desde otro equipo (iCloud, Google), no queda
 * ! registrada aquí: el botón aparece y, si se toca, el navegador avisa que ya existe.
 */
const KEY = "device-passkeys";
const EVENT = "device-passkeys-change";

/** `credential` falta en las registradas antes de guardarla (se guardaba solo el id, como texto). */
type DevicePasskey = { id: string; credential?: PasskeyCredential };

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function parse(raw: string): DevicePasskey[] {
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value
      .map((item: unknown) => (typeof item === "string" ? { id: item } : (item as DevicePasskey | null)))
      .filter((item): item is DevicePasskey => typeof item?.id === "string");
  } catch {
    return [];
  }
}

function save(passkeys: DevicePasskey[]) {
  localStorage.setItem(KEY, JSON.stringify(passkeys));
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

/** Ids de las passkeys registradas en este dispositivo (en el servidor, ninguna). */
export function useDevicePasskeys(): string[] {
  return parse(useSyncExternalStore(subscribe, read, () => "[]")).map(({ id }) => id);
}

/** Recuerda la passkey recién registrada en este dispositivo. */
export function rememberDevicePasskey(passkey: DevicePasskey) {
  try {
    save([...parse(read()).filter(({ id }) => id !== passkey.id), passkey]);
  } catch {
    // * Sin almacenamiento (ej: navegación privada estricta), solo no se marca el dispositivo.
  }
}

/**
 * Olvida una passkey ya quitada de la cuenta y, si se registró en este dispositivo, avisa al gestor de contraseñas
 * para que no la siga ofreciendo. De una registrada en otro no se sabe lo necesario para avisar.
 */
export function forgetDevicePasskey(id: string) {
  const passkeys = parse(read());
  const removed = passkeys.find((passkey) => passkey.id === id);
  if (!removed) return;
  try {
    save(passkeys.filter((passkey) => passkey !== removed));
  } catch {
    // * Sin almacenamiento, igual se avisa.
  }
  if (removed.credential) void signalRemovedPasskey(removed.credential);
}
