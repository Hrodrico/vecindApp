"use client";

import { useSyncExternalStore } from "react";

/**
 * * Qué passkeys se registraron en este dispositivo. El servidor no lo sabe (una passkey no dice en qué
 * * equipo vive), así que el navegador guarda el id de la que registró. Con eso Mi Perfil marca "Este
 * * dispositivo" y no ofrece agregar otra, que el navegador rechazaría ("ya tiene una passkey").
 * ! Una passkey creada antes de este cambio, o sincronizada desde otro equipo (iCloud, Google), no queda
 * ! registrada aquí: el botón aparece y, si se toca, el navegador avisa que ya existe.
 */
const KEY = "device-passkeys";
const EVENT = "device-passkeys-change";

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function parse(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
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
  return parse(useSyncExternalStore(subscribe, read, () => "[]"));
}

/** Recuerda la passkey recién registrada en este dispositivo. */
export function rememberDevicePasskey(id: string) {
  try {
    const ids = parse(read());
    if (!ids.includes(id)) localStorage.setItem(KEY, JSON.stringify([...ids, id]));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // * Sin almacenamiento (ej: navegación privada estricta), solo no se marca el dispositivo.
  }
}
