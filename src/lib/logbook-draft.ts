/**
 * Lo que se alcanzó a escribir en otra pantalla antes de pasar al libro de novedades (ej: la nota de un aviso de
 * mascota). Va en sessionStorage y no en la dirección, que queda en el historial; se borra al leerlo.
 */
const KEY = "libro-borrador";

export function saveLogbookDraft(text: string) {
  try {
    if (text.trim()) sessionStorage.setItem(KEY, text.trim());
    else sessionStorage.removeItem(KEY);
  } catch {
    // * Sin almacenamiento (ej: navegación privada estricta), el libro parte vacío.
  }
}

export function takeLogbookDraft(): string {
  try {
    const text = sessionStorage.getItem(KEY) ?? "";
    sessionStorage.removeItem(KEY);
    return text;
  } catch {
    return "";
  }
}
