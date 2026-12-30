"use client";

import Link from "next/link";
import { saveLogbookDraft, type LogbookDraft } from "@/lib/logbook-draft";
import type { ResultAction } from "@/components/ui/action-result";
import { ActionForm } from "@/components/ui/ActionForm";
import { buttonClass } from "@/components/ui/button-styles";
import { ConfirmSubmit } from "@/components/ui/ConfirmSubmit";

type Props = {
  id: string;
  /** Con lo que parte la novedad en el libro. */
  draft: LogbookDraft;
  logbookHref?: string;
  /** Recibe `id`. */
  action: ResultAction;
};

/**
 * Qué hacer con el aviso de un vecino si no está en el censo: anotarlo en el libro, con su foto (el aviso se cierra
 * recién al guardar la novedad), o cerrarlo porque ya no está.
 */
export function PetReportActions({ id, draft, logbookHref, action }: Props) {
  return (
    <>
      {logbookHref && (
        <Link
          href={logbookHref}
          onClick={() => saveLogbookDraft({ ...draft, reportId: id })}
          className={buttonClass("secondary", "sm")}
        >
          No está: anotar en el libro
        </Link>
      )}
      <ActionForm action={action} className="contents">
        <input type="hidden" name="id" value={id} />
        <ConfirmSubmit
          label="Ya no está ahí"
          question="¿Ya no está ahí? El aviso se cierra."
          confirmLabel="Sí, cerrar"
          variant="secondary"
          size="sm"
        />
      </ActionForm>
    </>
  );
}
