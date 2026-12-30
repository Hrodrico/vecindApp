import { duplicateMessages, type ChangeResult } from "@/lib/store/types";

/** Errores de la base → mensaje para la persona. Los comparten el almacén (store/) y las tareas del sistema. */

export type DbError = { code?: string; message: string };

export function fail(what: string, error: { message: string }): never {
  throw new Error(`No se pudo ${what}: ${error.message}`);
}

/**
 * Error de un cambio de vecinos → mensaje para la administración. Los datos repetidos y los permisos
 * se informan; lo inesperado se lanza (lo registra el servidor).
 * * Los 42501 del trigger guard_people_changes ya traen un mensaje en español; los de RLS, no.
 */
export function changeError(what: string, error: DbError): ChangeResult {
  if (error.code === "23505") {
    const field = (["email", "foreign_id", "rut", "plate"] as const).find((name) => error.message.includes(name));
    return { ok: false, message: field ? duplicateMessages[field] : duplicateMessages.membership };
  }
  if (error.code === "42501") {
    return {
      ok: false,
      message: error.message.includes("row-level security") ? `No tienes permiso para ${what}.` : error.message,
    };
  }
  // * 22023: una regla de la función (ej: el máximo diario). La base la explica en español.
  if (error.code === "22023") return { ok: false, message: error.message };
  // * P0002: la función no encontró el registro (otra persona lo borró); 22P02: un id que no es uuid.
  if (error.code === "P0002" || error.code === "22P02")
    return { ok: false, message: "Ya no existe. Recarga la página." };
  fail(what, error);
}

/**
 * Errores de la huella: los de la base ya están en español y le sirven al conserje (QR vencido, huella de otro).
 * Una credencial repetida es la de otro conserje en el mismo celular.
 */
export function passkeyError(what: string, error: DbError): ChangeResult {
  if (error.code === "23505") return { ok: false, message: "Esa huella ya está registrada para otro conserje." };
  if (error.code === "P0002" || error.code === "42501") return { ok: false, message: error.message };
  return changeError(what, error);
}
