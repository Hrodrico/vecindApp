import { cookies } from "next/headers";

/**
 * Aviso de un solo uso para una acción que redirige (ej: borrar una publicación y volver al muro): el
 * formulario desaparece con la navegación, así que el servidor deja el mensaje en una cookie corta y
 * `FlashToast` lo muestra al llegar a la otra página y la borra.
 * ! No es httpOnly: la lee el navegador. Solo lleva el texto del mensaje, nunca datos personales.
 */
export const FLASH_COOKIE = "flash";

export async function setFlash(message: string): Promise<void> {
  (await cookies()).set(FLASH_COOKIE, message, {
    path: "/",
    maxAge: 60,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}
