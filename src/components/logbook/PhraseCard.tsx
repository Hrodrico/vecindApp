"use client";

import type { LogbookPhrase } from "@/types/content";
import type { ResultAction } from "@/components/ui/action-result";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { ConfirmForm } from "@/components/residents/ConfirmForm";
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
    <article
      aria-label={phrase.text}
      className="relative flex min-h-14 items-center rounded-2xl border border-border bg-background p-4"
    >
      <p className="pr-12 font-semibold">{phrase.text}</p>
      <ActionMenu
        label={`Opciones de "${phrase.text}"`}
        actions={[
          {
            id: "edit",
            label: "Editar",
            panel: (
              <PhraseForm action={saveAction} id={phrase.id} initial={phrase.text} submitLabel="Guardar cambios" />
            ),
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
