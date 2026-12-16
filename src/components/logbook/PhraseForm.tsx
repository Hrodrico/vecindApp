"use client";

import { useActionState, useState } from "react";
import { MAX_LOGBOOK_ACTIVITY, MAX_LOGBOOK_NOTES } from "@/lib/logbook";
import { idle, type ResultAction } from "@/components/ui/action-result";
import { buttonClass } from "@/components/ui/button-styles";
import { TextField } from "@/components/ui/FormField";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { FormMessage } from "@/components/ui/FormMessage";

type Props = {
  /** Recibe `text`, `notes` y, al corregir una, `id`. */
  action: ResultAction;
  id?: string;
  initial?: { text: string; notes: string };
  submitLabel: string;
};

/** Una frase rápida del libro: lo que se anota en cada turno, ya escrito. */
export function PhraseForm({ action, id, initial, submitLabel }: Props) {
  const [state, formAction, pending] = useActionState(action, idle);
  const [text, setText] = useState(initial?.text ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [seen, setSeen] = useState(state);
  // * Agregada, el campo queda vacío para la siguiente.
  if (state !== seen) {
    setSeen(state);
    if (state.status === "success" && !id) {
      setText("");
      setNotes("");
    }
  }

  return (
    <form action={formAction} className="space-y-3">
      {id && <input type="hidden" name="id" value={id} />}
      <TextField
        id={`phrase-${id ?? "new"}`}
        name="text"
        label="Frase"
        placeholder="Ej: Ronda perimetral sin novedades"
        maxLength={MAX_LOGBOOK_ACTIVITY}
        autoComplete="off"
        required
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <RichTextEditor
        id={`phrase-notes-${id ?? "new"}`}
        name="notes"
        label={
          <>
            Detalle <span className="font-normal text-muted">(opcional)</span>
          </>
        }
        hint="Al tocar la frase, también llena el detalle."
        placeholder="Ej: Portones cerrados, sala de basura y estacionamientos revisados."
        rows={3}
        maxLength={MAX_LOGBOOK_NOTES}
        emojis={false}
        value={notes}
        onChange={setNotes}
      />
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${buttonClass("primary")} w-full sm:w-auto`}>
        {pending ? "Guardando…" : submitLabel}
      </button>
    </form>
  );
}
