"use client";

import { toast } from "sonner";

/**
 * Notificaciones de la app (ej: "Patente BBCC-12 agregada"). Única puerta a la librería (Sonner): el
 * resto del código usa `notify` y no la importa, así cambiarla toca solo este archivo y `Toaster`.
 * * Los errores de un formulario se muestran junto a él (`FormMessage`); aquí van los éxitos y los
 * * errores de acciones sin formulario (ej: borrar un comentario).
 */
export const notify = {
  success: (message: string) => toast.success(toastText(message), { duration: durationFor(message) }),
  error: (message: string) => toast.error(toastText(message), { duration: durationFor(message) + 2000 }),
};

/**
 * Las notificaciones van sin punto final (son avisos cortos, no frases de un texto). Se quita aquí, en un
 * solo lugar: las acciones devuelven el mismo mensaje que se muestra junto a un formulario, que sí lo lleva.
 */
export function toastText(message: string): string {
  return message.trim().replace(/(?<!\.)\.$/, "");
}

/** Mensajes largos (ej: un ingreso con su estacionamiento) quedan más tiempo para alcanzar a leerlos. */
function durationFor(message: string): number {
  return Math.min(10_000, 4000 + message.length * 30);
}
