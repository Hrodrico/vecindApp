/**
 * Lo que se alcanzó a escribir en otra pantalla antes de pasar al libro de novedades (ej: la nota de un aviso de
 * mascota, o el aviso de un vecino con su foto). Va en sessionStorage y no en la dirección, que queda en el historial;
 * se borra al leerlo.
 */
const KEY = "libro-borrador";

/** `photo`: la dirección de una foto de la app, que el libro vuelve a adjuntar. */
export type LogbookDraft = {
  text: string;
  photo?: string;
  /** El aviso de un vecino del que viene: se cierra al guardar la novedad, no antes. */
  reportId?: string;
};

export function saveLogbookDraft({ text, photo, reportId }: LogbookDraft) {
  try {
    if (text.trim()) sessionStorage.setItem(KEY, JSON.stringify({ text: text.trim(), photo, reportId }));
    else sessionStorage.removeItem(KEY);
  } catch {
    // * Sin almacenamiento (ej: navegación privada estricta), el libro parte vacío.
  }
}

export function takeLogbookDraft(): LogbookDraft | null {
  try {
    const saved = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return saved ? (JSON.parse(saved) as LogbookDraft) : null;
  } catch {
    return null;
  }
}
