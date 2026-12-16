"use client";

import type { LogbookPhrase } from "@/types/content";
import type { ResultAction } from "@/components/ui/action-result";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { ConfirmForm } from "@/components/residents/ConfirmForm";
import { stripRichText } from "@/lib/rich-text";
import { PhraseForm } from "./PhraseForm";

type Props = {
  phrase: LogbookPhrase;
  saveAction: ResultAction;
  /** Recibe `id`. */
  deleteAction: ResultAction;
};

/** Una frase rápida en su mantenedor y, en el menú ⋮, editarla o borrarla. */
export function PhraseCard({ phrase, saveAction, deleteAction }: Props) {
  return (
    <article aria-label={phrase.text} className="relative space-y-1 rounded-2xl border border-border bg-background p-4">
      {/* * Un bloque, no una fila: el panel de Editar o Borrar se abre bajo la frase, a lo ancho de la tarjeta. */}
      <p className="flex min-h-6 items-center pr-12 font-semibold">{phrase.text}</p>
      {phrase.notes && <p className="line-clamp-2 pr-12 text-sm text-muted">{stripRichText(phrase.notes)}</p>}
      <ActionMenu
        label={`Opciones de "${phrase.text}"`}
        actions={[
          {
            id: "edit",
            label: "Editar",
            panel: <PhraseForm action={saveAction} id={phrase.id} initial={phrase} submitLabel="Guardar cambios" />,
          },
          {
            id: "delete",
            label: "Borrar",
            destructive: true,
            panel: (
              <ConfirmForm
                action={deleteAction}
                fields={{ id: phrase.id }}
                title={`¿Borrar "${phrase.text}"?`}
                text="Deja de estar entre las frases rápidas. Lo ya anotado con ella no cambia."
                button="Sí, borrar"
              />
            ),
          },
        ]}
      />
    </article>
  );
}
